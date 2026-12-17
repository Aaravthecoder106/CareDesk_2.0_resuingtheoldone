import { NextRequest, NextResponse, after } from 'next/server'
import { logger } from '@/lib/logger'
import { downloadTwilioMedia, verifyTwilioSignature } from '@/lib/whatsapp/twilio-client'
import { processIncomingWhatsAppMessage, type WhatsAppMessagePayload } from '@/lib/whatsapp/pipeline'

const processedSids = new Set<string>()
const MAX_PROCESSED_SIDS = 500

function twimlOk() {
  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  })
}

export async function GET() {
  return NextResponse.json({ ok: true, gateway: 'twilio' })
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const form = new URLSearchParams(rawBody)
    const params: Record<string, string> = {}
    for (const [key, value] of form.entries()) {
      params[key] = value
    }

    const reqUrl = new URL(req.url)
    const fwdProto = req.headers.get('x-forwarded-proto') || 'https'
    const fwdHost = req.headers.get('x-forwarded-host') || req.headers.get('host') || reqUrl.host
    const candidateUrls = [
      req.url,
      `${fwdProto}://${fwdHost}${reqUrl.pathname}${reqUrl.search}`,
      `https://${fwdHost}${reqUrl.pathname}`,
    ]

    const signature = req.headers.get('x-twilio-signature')
    if (!verifyTwilioSignature(candidateUrls, params, signature)) {
      logger.warn({ route: '/api/webhooks/twilio:POST', hasSignature: !!signature }, 'Rejected Twilio webhook with invalid signature')
      return NextResponse.json({ error: 'Invalid Twilio signature' }, { status: 401 })
    }

    const messageSid = params.MessageSid || params.SmsMessageSid || `twilio-${Date.now()}`
    if (processedSids.has(messageSid)) {
      logger.info({ route: '/api/webhooks/twilio:POST', messageSid }, 'Duplicate Twilio webhook ignored')
      return twimlOk()
    }
    processedSids.add(messageSid)
    if (processedSids.size > MAX_PROCESSED_SIDS) {
      const oldest = processedSids.values().next().value
      if (oldest) processedSids.delete(oldest)
    }

    const rawFrom = params.From || ''
    const senderPhone = rawFrom.replace(/^whatsapp:/i, '').trim()
    if (!senderPhone) {
      return twimlOk()
    }

    const textBody = (params.Body || '').trim()
    const profileName = params.ProfileName || undefined
    const numMedia = Number.parseInt(params.NumMedia || '0', 10) || 0
    const mediaUrl = params.MediaUrl0 || ''
    const mediaMime = params.MediaContentType0 || ''

    if (numMedia === 0 && textBody.toLowerCase().startsWith('join ')) {
      logger.info({ route: '/api/webhooks/twilio:POST', senderPhone }, 'Ignoring Twilio sandbox join command')
      return twimlOk()
    }

    if (numMedia === 0 && !textBody) {
      return twimlOk()
    }

    const msgType =
      numMedia > 0 && mediaUrl
        ? mediaMime.startsWith('image/')
          ? 'image'
          : mediaMime.startsWith('audio/')
            ? 'audio'
            : 'document'
        : 'text'

    logger.info({
      route: '/api/webhooks/twilio:POST',
      senderPhone,
      messageSid,
      msgType,
      numMedia,
      mediaMime: mediaMime || undefined,
    }, 'Incoming Twilio WhatsApp message accepted')

    after(async () => {
      try {
        let directMedia: WhatsAppMessagePayload['directMedia']
        if (numMedia > 0 && mediaUrl) {
          const downloaded = await downloadTwilioMedia(mediaUrl)
          const resolvedMime =
            (downloaded.contentType && downloaded.contentType !== 'application/octet-stream'
              ? downloaded.contentType
              : mediaMime) ||
            (msgType === 'image' ? 'image/jpeg' : msgType === 'audio' ? 'audio/ogg' : 'application/pdf')

          const ext = resolvedMime.includes('pdf')
            ? 'pdf'
            : resolvedMime.includes('png')
              ? 'png'
              : resolvedMime.includes('jpeg') || resolvedMime.includes('jpg')
                ? 'jpg'
                : resolvedMime.includes('ogg')
                  ? 'ogg'
                  : 'bin'

          directMedia = {
            buffer: downloaded.buffer,
            mimeType: resolvedMime,
            filename: `whatsapp-${Date.now()}.${ext}`,
          }
        }

        const payload: WhatsAppMessagePayload = {
          from: senderPhone,
          id: messageSid,
          timestamp: String(Math.floor(Date.now() / 1000)),
          type: msgType,
          caption: numMedia > 0 ? textBody : undefined,
          text: msgType === 'text' ? { body: textBody } : undefined,
          directMedia,
        }

        const result = await processIncomingWhatsAppMessage({
          senderPhone,
          message: payload,
          contactName: profileName,
        })
        logger.info({ route: '/api/webhooks/twilio:after', result }, 'Background Twilio processing complete')
      } catch (err) {
        logger.error({
          route: '/api/webhooks/twilio:after',
          err: err instanceof Error ? err.message : String(err),
        }, 'Unhandled error in Twilio background processing')
      }
    })

    return twimlOk()
  } catch (err) {
    logger.error({
      route: '/api/webhooks/twilio:POST',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to process Twilio webhook')
    return twimlOk()
  }
}
