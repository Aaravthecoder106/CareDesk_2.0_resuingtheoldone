import 'server-only'
import crypto from 'crypto'
import { env } from '@/env'
import { logger } from '@/lib/logger'

function getOpenWAConfig() {
  const baseUrl = (process.env.OPENWA_BASE_URL || env.OPENWA_BASE_URL || '').replace(/\/+$/, '')
  const apiKey = process.env.OPENWA_API_KEY || env.OPENWA_API_KEY || ''
  const sessionId = process.env.OPENWA_SESSION_ID || env.OPENWA_SESSION_ID || ''
  const webhookSecret = process.env.OPENWA_WEBHOOK_SECRET || env.OPENWA_WEBHOOK_SECRET || ''
  return { baseUrl, apiKey, sessionId, webhookSecret }
}

export function isOpenWAConfigured(): boolean {
  const { baseUrl, apiKey, sessionId } = getOpenWAConfig()
  return (
    !!baseUrl && baseUrl !== 'placeholder' &&
    !!apiKey && apiKey !== 'placeholder' &&
    !!sessionId && sessionId !== 'placeholder'
  )
}

export function toOpenWAChatId(phoneOrChatId: string): string {
  const trimmed = phoneOrChatId.trim()
  if (trimmed.includes('@')) return trimmed
  const digits = trimmed.replace(/\D/g, '')
  return `${digits}@c.us`
}

export function verifyOpenWASignature(rawBody: string, signatureHeader: string | null): boolean {
  const { webhookSecret } = getOpenWAConfig()
  if (!webhookSecret || webhookSecret === 'placeholder') {
    return true
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false
  }
  const providedHex = signatureHeader.slice('sha256='.length).trim()
  const expectedHex = crypto.createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex')
  const a = Buffer.from(providedHex, 'hex')
  const b = Buffer.from(expectedHex, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function sendOpenWATextMessage(
  recipientPhoneOrChatId: string,
  messageText: string
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const { baseUrl, apiKey, sessionId } = getOpenWAConfig()
  if (!isOpenWAConfigured()) {
    return { ok: false, error: 'OpenWA credentials not configured' }
  }

  const chatId = toOpenWAChatId(recipientPhoneOrChatId)
  const endpoint = `${baseUrl}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`

  logger.info({ route: 'sendOpenWATextMessage', chatId, endpoint }, 'Sending WhatsApp message via OpenWA')

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chatId,
        text: messageText,
      }),
    })

    if (!res.ok) {
      const errorText = await res.text()
      logger.error({ route: 'sendOpenWATextMessage', status: res.status, errorText, chatId }, 'OpenWA send-text failed')
      return { ok: false, error: errorText }
    }

    const data = (await res.json()) as { messageId?: string }
    logger.info({ route: 'sendOpenWATextMessage', chatId, messageId: data.messageId }, 'OpenWA message sent')
    return { ok: true, messageId: data.messageId }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error({ route: 'sendOpenWATextMessage', chatId, err: msg }, 'Exception sending OpenWA message')
    return { ok: false, error: msg }
  }
}

export async function downloadOpenWAMedia(
  sessionId: string,
  chatId: string,
  messageId: string
): Promise<{ buffer: Buffer; contentType?: string }> {
  const { baseUrl, apiKey } = getOpenWAConfig()
  if (!baseUrl || baseUrl === 'placeholder' || !apiKey || apiKey === 'placeholder') {
    throw new Error('OpenWA base URL or API key not configured')
  }

  const endpoint = `${baseUrl}/api/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(chatId)}/${encodeURIComponent(messageId)}/media`
  logger.info({ route: 'downloadOpenWAMedia', chatId, messageId }, 'Fetching media binary from OpenWA')

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      'X-API-Key': apiKey,
    },
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`OpenWA media download failed (${res.status}): ${errText}`)
  }

  const contentType = res.headers.get('content-type') || undefined
  const arrayBuffer = await res.arrayBuffer()
  return { buffer: Buffer.from(arrayBuffer), contentType }
}
