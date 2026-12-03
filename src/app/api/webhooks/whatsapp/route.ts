import { NextRequest, NextResponse, after } from 'next/server'
import { env } from '@/env'
import { logger } from '@/lib/logger'
import { processIncomingWhatsAppMessage, type WhatsAppMessagePayload } from '@/lib/whatsapp/pipeline'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || env.WHATSAPP_VERIFY_TOKEN

  logger.info({ route: '/api/webhooks/whatsapp:GET', mode, hasToken: !!token }, 'Meta webhook verification request received')

  if (mode === 'subscribe' && token && token === verifyToken) {
    logger.info({ route: '/api/webhooks/whatsapp:GET' }, 'Meta webhook verification successful, responding with hub.challenge')
    return new Response(challenge ?? '', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  logger.warn({ route: '/api/webhooks/whatsapp:GET', mode, tokenMatched: token === verifyToken }, 'Meta webhook verification failed (forbidden)')
  return new Response('Forbidden', { status: 403 })
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json()
    const entry = rawBody?.entry?.[0]
    const change = entry?.changes?.[0]
    const value = change?.value
    const messages = value?.messages
    const statuses = value?.statuses

    if (Array.isArray(statuses) && statuses.length > 0) {
      for (const st of statuses) {
        if (st?.status === 'failed' || st?.errors) {
          logger.error({
            route: '/api/webhooks/whatsapp:status',
            status: st.status,
            recipientId: st.recipient_id,
            messageId: st.id,
            errors: st.errors,
          }, 'Meta WhatsApp message delivery failed')
        } else {
          logger.info({
            route: '/api/webhooks/whatsapp:status',
            status: st?.status,
            recipientId: st?.recipient_id,
            messageId: st?.id,
          }, 'Meta WhatsApp message status update')
        }
      }
    }

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ ok: true, status: 'acknowledged_status_or_empty' })
    }

    const message = messages[0] as WhatsAppMessagePayload
    const senderPhone = message.from
    const contactName = value?.contacts?.[0]?.profile?.name

    logger.info({
      route: '/api/webhooks/whatsapp:POST',
      senderPhone,
      messageType: message.type,
      messageId: message.id,
      contactName,
    }, 'Incoming WhatsApp message accepted')

    after(async () => {
      try {
        const result = await processIncomingWhatsAppMessage({
          senderPhone,
          message,
          contactName,
          metadata: value?.metadata,
        })
        logger.info({ route: '/api/webhooks/whatsapp:after', result }, 'Background WhatsApp message processing complete')
      } catch (err) {
        logger.error({
          route: '/api/webhooks/whatsapp:after',
          err: err instanceof Error ? err.message : String(err),
        }, 'Unhandled error in background WhatsApp message processing')
      }
    })

    return new Response('EVENT_RECEIVED', { status: 200 })
  } catch (err) {
    logger.error({
      route: '/api/webhooks/whatsapp:POST',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to parse incoming WhatsApp webhook request')
    return new Response('EVENT_RECEIVED', { status: 200 })
  }
}
