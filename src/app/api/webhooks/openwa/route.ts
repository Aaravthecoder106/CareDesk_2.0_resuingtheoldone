import { NextRequest, NextResponse, after } from 'next/server'
import { logger } from '@/lib/logger'
import { verifyOpenWASignature } from '@/lib/whatsapp/openwa-client'
import { processIncomingWhatsAppMessage, type WhatsAppMessagePayload } from '@/lib/whatsapp/pipeline'

const processedKeys = new Set<string>()
const MAX_PROCESSED_KEYS = 500

interface OpenWAIncomingData {
  id: string
  from: string
  to?: string
  chatId?: string
  body?: string
  type?: string
  timestamp?: number
  fromMe?: boolean
  isGroup?: boolean
  kind?: string
  senderPhone?: string | null
  contact?: { name?: string; pushName?: string }
  media?: {
    mimetype?: string
    filename?: string
    data?: string
    omitted?: boolean
    sizeBytes?: number
  }
}

interface OpenWAWebhookEnvelope {
  event?: string
  sessionId?: string
  idempotencyKey?: string
  data?: OpenWAIncomingData
}

export async function GET() {
  return NextResponse.json({ ok: true, gateway: 'openwa' })
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-openwa-signature')

    if (!verifyOpenWASignature(rawBody, signature)) {
      logger.warn({ route: '/api/webhooks/openwa:POST' }, 'Rejected OpenWA webhook with invalid HMAC signature')
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const envelope = JSON.parse(rawBody) as OpenWAWebhookEnvelope
    const { event, sessionId, idempotencyKey, data } = envelope

    if (event !== 'message.received' || !data) {
      return NextResponse.json({ ok: true, ignored: true, event })
    }

    if (data.fromMe || data.isGroup || (data.kind && data.kind !== 'individual')) {
      return NextResponse.json({ ok: true, ignored: true, reason: 'non_individual_or_self' })
    }

    if (idempotencyKey) {
      if (processedKeys.has(idempotencyKey)) {
        return NextResponse.json({ ok: true, duplicate: true })
      }
      if (processedKeys.size >= MAX_PROCESSED_KEYS) {
        const oldest = processedKeys.values().next().value
        if (oldest) processedKeys.delete(oldest)
      }
      processedKeys.add(idempotencyKey)
    }

    const senderPhone =
      (data.senderPhone && String(data.senderPhone).trim()) ||
      String(data.from || '').replace(/@.*/, '')

    const replyChatId = data.chatId || data.from
    const msgType = data.type || 'text'
    const contactName = data.contact?.name || data.contact?.pushName

    const inlineBuffer = data.media?.data
      ? Buffer.from(data.media.data, 'base64')
      : undefined

    const isMediaType = ['image', 'document', 'audio', 'voice'].includes(msgType)

    const payload: WhatsAppMessagePayload = {
      from: senderPhone,
      id: data.id,
      timestamp: String(data.timestamp ?? Math.floor(Date.now() / 1000)),
      type: msgType,
      chatId: replyChatId,
      text: msgType === 'text' ? { body: data.body || '' } : undefined,
      caption: isMediaType ? data.body || '' : undefined,
      directMedia: isMediaType
        ? {
            buffer: inlineBuffer,
            mimeType: data.media?.mimetype || (msgType === 'document' ? 'application/pdf' : msgType === 'image' ? 'image/jpeg' : 'audio/ogg'),
            filename: data.media?.filename,
            openwaSessionId: sessionId,
            openwaMessageId: data.id,
          }
        : undefined,
    }

    logger.info({
      route: '/api/webhooks/openwa:POST',
      senderPhone,
      replyChatId,
      msgType,
      hasInlineMedia: !!inlineBuffer,
      mediaOmitted: !!data.media?.omitted,
    }, 'Incoming OpenWA message accepted')

    after(async () => {
      try {
        const result = await processIncomingWhatsAppMessage({
          senderPhone,
          message: payload,
          contactName,
        })
        logger.info({ route: '/api/webhooks/openwa:after', result }, 'Background OpenWA processing complete')
      } catch (err) {
        logger.error({
          route: '/api/webhooks/openwa:after',
          err: err instanceof Error ? err.message : String(err),
        }, 'Unhandled error in OpenWA background processing')
      }
    })

    return NextResponse.json({ ok: true, received: true })
  } catch (err) {
    logger.error({
      route: '/api/webhooks/openwa:POST',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to process OpenWA webhook')
    return NextResponse.json({ ok: true, error: 'parse_error' })
  }
}
