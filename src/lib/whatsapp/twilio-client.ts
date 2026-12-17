import 'server-only'
import crypto from 'crypto'
import { env } from '@/env'
import { logger } from '@/lib/logger'

function getTwilioConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || env.TWILIO_ACCOUNT_SID || '').trim()
  const authToken = (process.env.TWILIO_AUTH_TOKEN || env.TWILIO_AUTH_TOKEN || '').trim()
  const whatsappFrom = (process.env.TWILIO_WHATSAPP_FROM || env.TWILIO_WHATSAPP_FROM || '').trim()
  const consentContentSid = (process.env.TWILIO_CONSENT_CONTENT_SID || env.TWILIO_CONSENT_CONTENT_SID || '').trim()
  const checkinContentSid = (process.env.TWILIO_CHECKIN_CONTENT_SID || env.TWILIO_CHECKIN_CONTENT_SID || '').trim()
  return { accountSid, authToken, whatsappFrom, consentContentSid, checkinContentSid }
}

export function isTwilioConfigured(): boolean {
  const { accountSid, authToken, whatsappFrom } = getTwilioConfig()
  return Boolean(
    accountSid &&
      accountSid !== 'placeholder' &&
      authToken &&
      authToken !== 'placeholder' &&
      whatsappFrom &&
      whatsappFrom !== 'placeholder'
  )
}

export function getTwilioTemplateSids() {
  const { consentContentSid, checkinContentSid } = getTwilioConfig()
  return {
    consentContentSid: consentContentSid && consentContentSid !== 'placeholder' ? consentContentSid : undefined,
    checkinContentSid: checkinContentSid && checkinContentSid !== 'placeholder' ? checkinContentSid : undefined,
  }
}

export function toTwilioWhatsAppAddress(phoneOrAddress: string): string {
  const trimmed = phoneOrAddress.trim()
  if (trimmed.toLowerCase().startsWith('whatsapp:')) {
    const rest = trimmed.slice('whatsapp:'.length).trim()
    const digits = rest.replace(/\D/g, '')
    return digits ? `whatsapp:+${digits}` : trimmed
  }
  const digits = trimmed.replace(/\D/g, '')
  return `whatsapp:+${digits}`
}

function computeTwilioSignature(url: string, params: Record<string, string>, authToken: string): string {
  const sortedKeys = Object.keys(params).sort()
  let payload = url
  for (const key of sortedKeys) {
    payload += key + (params[key] ?? '')
  }
  return crypto.createHmac('sha1', authToken).update(payload, 'utf8').digest('base64')
}

export function verifyTwilioSignature(
  candidateUrls: string[],
  params: Record<string, string>,
  signatureHeader: string | null
): boolean {
  const { authToken } = getTwilioConfig()
  if (!authToken || authToken === 'placeholder') {
    return true
  }
  if (!signatureHeader) {
    return false
  }

  const provided = Buffer.from(signatureHeader.trim(), 'utf8')
  const uniqueUrls = [...new Set(candidateUrls.filter(Boolean))]

  for (const url of uniqueUrls) {
    const expected = Buffer.from(computeTwilioSignature(url, params, authToken), 'utf8')
    if (expected.length === provided.length && crypto.timingSafeEqual(expected, provided)) {
      return true
    }
  }
  return false
}

export async function sendTwilioWhatsAppMessage(
  recipientPhone: string,
  messageText: string,
  options?: {
    contentSid?: string
    contentVariables?: Record<string, string>
  }
): Promise<{ ok: boolean; messageId?: string; error?: string; errorCode?: string }> {
  const { accountSid, authToken, whatsappFrom } = getTwilioConfig()
  if (!isTwilioConfigured()) {
    return { ok: false, error: 'Twilio WhatsApp credentials are not configured', errorCode: 'NOT_CONFIGURED' }
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`
  const fromAddress = toTwilioWhatsAppAddress(whatsappFrom)
  const toAddress = toTwilioWhatsAppAddress(recipientPhone)
  const safeBody = messageText.length > 1580 ? `${messageText.slice(0, 1577)}...` : messageText

  logger.info(
    { route: 'sendTwilioWhatsAppMessage', fromAddress, toAddress, hasContentSid: !!options?.contentSid },
    'Sending WhatsApp message via Twilio'
  )

  try {
    const authHeader = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`
    const formParams: Record<string, string> = {
      From: fromAddress,
      To: toAddress,
    }

    if (options?.contentSid && options.contentSid !== 'placeholder') {
      formParams.ContentSid = options.contentSid
      if (options.contentVariables) {
        formParams.ContentVariables = JSON.stringify(options.contentVariables)
      }
    } else {
      formParams.Body = safeBody
    }

    const form = new URLSearchParams(formParams)

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    })

    if (!res.ok) {
      const errorText = await res.text()
      let errorCode: string | undefined
      let parsedMsg = errorText
      try {
        const parsed = JSON.parse(errorText) as { code?: number | string; message?: string }
        if (parsed.code !== undefined) errorCode = String(parsed.code)
        if (parsed.message) parsedMsg = parsed.message
      } catch {
        // Keep raw error text
      }
      logger.error({ route: 'sendTwilioWhatsAppMessage', status: res.status, errorCode, errorText, toAddress }, 'Twilio message send failed')
      return { ok: false, error: parsedMsg, errorCode }
    }

    const data = (await res.json()) as { sid?: string; status?: string }
    logger.info({ route: 'sendTwilioWhatsAppMessage', toAddress, sid: data.sid, status: data.status }, 'Twilio WhatsApp message sent')
    return { ok: true, messageId: data.sid }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error({ route: 'sendTwilioWhatsAppMessage', toAddress, err: msg }, 'Exception sending Twilio message')
    return { ok: false, error: msg }
  }
}

export async function downloadTwilioMedia(mediaUrl: string): Promise<{ buffer: Buffer; contentType?: string }> {
  const { accountSid, authToken } = getTwilioConfig()
  if (!accountSid || accountSid === 'placeholder' || !authToken || authToken === 'placeholder') {
    throw new Error('Twilio credentials are not configured')
  }

  const authHeader = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`
  logger.info({ route: 'downloadTwilioMedia' }, 'Fetching media from Twilio')

  let res = await fetch(mediaUrl, {
    method: 'GET',
    headers: { Authorization: authHeader },
    redirect: 'manual',
  })

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get('location')
    if (!location) {
      throw new Error(`Twilio media redirect (${res.status}) missing location header`)
    }
    res = await fetch(location, { method: 'GET' })
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Twilio media download failed (${res.status}): ${errText}`)
  }

  const contentType = res.headers.get('content-type') || undefined
  const arrayBuffer = await res.arrayBuffer()
  return { buffer: Buffer.from(arrayBuffer), contentType }
}
