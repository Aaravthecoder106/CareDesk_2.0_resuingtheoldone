import { NextRequest, NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { downloadTwilioMedia, verifyTwilioSignature } from '@/lib/whatsapp/twilio-client'
import { processIncomingWhatsAppMessage, type WhatsAppMessagePayload } from '@/lib/whatsapp/pipeline'

const processedSids = new Set<string>()
const MAX_PROCESSED_SIDS = 500
const TWIML_WAIT_MS = 12_500

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function twimlEmpty() {
  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  })
}

function twimlMessage(body: string) {
  const safeBody = body.length > 1580 ? `${body.slice(0, 1577)}...` : body
  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(safeBody)}</Message></Response>`,
    {
      status: 200,
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
    }
  )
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
      return twimlEmpty()
    }
    processedSids.add(messageSid)
    if (processedSids.size > MAX_PROCESSED_SIDS) {
      const oldest = processedSids.values().next().value
      if (oldest) processedSids.delete(oldest)
    }

    const rawFrom = params.From || ''
    const senderPhone = rawFrom.replace(/^whatsapp:/i, '').trim()
    if (!senderPhone) {
      return twimlEmpty()
    }

    const buttonPayload = (params.ButtonPayload || '').trim()
    const buttonText = (params.ButtonText || '').trim()
    const textBody = (buttonPayload || buttonText || params.Body || '').trim()
    const profileName = params.ProfileName || undefined
    const numMedia = Number.parseInt(params.NumMedia || '0', 10) || 0
    const mediaUrl = params.MediaUrl0 || ''
    const mediaMime = params.MediaContentType0 || ''

    if (numMedia === 0 && textBody.toLowerCase().startsWith('join ')) {
      logger.info({ route: '/api/webhooks/twilio:POST', senderPhone }, 'Ignoring Twilio sandbox join command')
      return twimlEmpty()
    }

    if (numMedia === 0 && !textBody) {
      return twimlEmpty()
    }

    const msgType =
      numMedia > 0 && mediaUrl
        ? mediaMime.startsWith('image/')
          ? 'image'
          : mediaMime.startsWith('audio/')
            ? 'audio'
            : 'document'
        : buttonPayload || buttonText
          ? 'button'
          : 'text'

    logger.info({
      route: '/api/webhooks/twilio:POST',
      senderPhone,
      messageSid,
      msgType,
      numMedia,
      mediaMime: mediaMime || undefined,
    }, 'Incoming Twilio WhatsApp message accepted')

    const processingPromise = (async () => {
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
        button: msgType === 'button' ? { payload: buttonPayload || undefined, text: buttonText || textBody } : undefined,
        directMedia,
      }

      return processIncomingWhatsAppMessage({
        senderPhone,
        message: payload,
        contactName: profileName,
        skipOutboundSend: true,
      })
    })()

    const outcome = await Promise.race([
      processingPromise.then((res) => ({ timedOut: false as const, res })),
      new Promise<{ timedOut: true }>((resolve) => setTimeout(() => resolve({ timedOut: true }), TWIML_WAIT_MS)),
    ])

    if (outcome.timedOut) {
      logger.warn({ route: '/api/webhooks/twilio:POST', messageSid }, 'Twilio processing exceeded 12.5s window, sending acknowledgement TwiML')
      processingPromise.catch((err) => {
        logger.error({
          route: '/api/webhooks/twilio:background',
          err: err instanceof Error ? err.message : String(err),
        }, 'Background Twilio processing error after TwiML ack')
      })
      return twimlMessage('Thank you! CareDesk AI has received your message and is saving it for your caregiver now.')
    }

    logger.info({ route: '/api/webhooks/twilio:POST', result: outcome.res }, 'Twilio TwiML reply ready')
    if (outcome.res.elderReply) {
      return twimlMessage(outcome.res.elderReply)
    }
    return twimlEmpty()
  } catch (err) {
    logger.error({
      route: '/api/webhooks/twilio:POST',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to process Twilio webhook')
    return twimlEmpty()
  }
}
