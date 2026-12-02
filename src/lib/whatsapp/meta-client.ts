import 'server-only'
import { env } from '@/env'
import { logger } from '@/lib/logger'

const META_GRAPH_VERSION = 'v21.0'
const META_GRAPH_BASE_URL = `https://graph.facebook.com/${META_GRAPH_VERSION}`

export interface MetaMediaMetadata {
  id: string
  url: string
  mime_type: string
  sha256?: string
  file_size?: number
  messaging_product?: string
}

export interface SendWhatsAppMessageResponse {
  messaging_product: string
  contacts: Array<{ input: string; wa_id: string }>
  messages: Array<{ id: string }>
}

export async function getMetaMediaMetadata(mediaId: string): Promise<MetaMediaMetadata> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_ACCESS_TOKEN
  if (!token || token === 'placeholder') {
    throw new Error('WHATSAPP_ACCESS_TOKEN is not configured in environment variables')
  }

  const endpoint = `${META_GRAPH_BASE_URL}/${encodeURIComponent(mediaId)}`
  logger.info({ route: 'getMetaMediaMetadata', mediaId, endpoint }, 'Querying Meta Graph API for media URL')

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'User-Agent': 'CareDesk-WhatsApp-Client/2.0',
    },
  })

  if (!res.ok) {
    const errorText = await res.text()
    logger.error({ route: 'getMetaMediaMetadata', status: res.status, errorText }, 'Meta Graph API media metadata error')
    throw new Error(`Meta media metadata request failed (${res.status}): ${errorText}`)
  }

  const data = (await res.json()) as MetaMediaMetadata
  if (!data.url) {
    throw new Error('Meta media metadata response did not contain a download URL')
  }

  return data
}

export async function downloadMetaMediaBinary(downloadUrl: string): Promise<Buffer> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_ACCESS_TOKEN
  if (!token || token === 'placeholder') {
    throw new Error('WHATSAPP_ACCESS_TOKEN is not configured in environment variables')
  }

  logger.info({ route: 'downloadMetaMediaBinary' }, 'Downloading media binary from Meta URL')

  const res = await fetch(downloadUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'CareDesk-WhatsApp-Client/2.0',
    },
  })

  if (!res.ok) {
    const errorText = await res.text()
    logger.error({ route: 'downloadMetaMediaBinary', status: res.status, errorText }, 'Failed to download binary from Meta')
    throw new Error(`Meta binary download failed (${res.status}): ${errorText}`)
  }

  const arrayBuffer = await res.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

export async function sendWhatsAppTextMessage(
  recipientPhone: string,
  messageText: string
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_PHONE_NUMBER_ID

  if (!token || token === 'placeholder') {
    logger.warn({ route: 'sendWhatsAppTextMessage', recipientPhone }, 'WHATSAPP_ACCESS_TOKEN is not configured')
    return { ok: false, error: 'WHATSAPP_ACCESS_TOKEN is not configured' }
  }

  if (!phoneNumberId || phoneNumberId === 'placeholder') {
    logger.warn({ route: 'sendWhatsAppTextMessage', recipientPhone }, 'WHATSAPP_PHONE_NUMBER_ID is not configured')
    return { ok: false, error: 'WHATSAPP_PHONE_NUMBER_ID is not configured' }
  }

  const cleanTo = recipientPhone.replace(/\D/g, '')
  const endpoint = `${META_GRAPH_BASE_URL}/${encodeURIComponent(phoneNumberId)}/messages`

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanTo,
    type: 'text',
    text: {
      preview_url: false,
      body: messageText,
    },
  }

  logger.info({ route: 'sendWhatsAppTextMessage', to: cleanTo, endpoint }, 'Sending WhatsApp reply via Meta Graph API')

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'CareDesk-WhatsApp-Client/2.0',
      },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      const errorText = await res.text()
      logger.error({ route: 'sendWhatsAppTextMessage', status: res.status, errorText, to: cleanTo }, 'Meta send message failed')
      return { ok: false, error: errorText }
    }

    const data = (await res.json()) as SendWhatsAppMessageResponse
    const messageId = data.messages?.[0]?.id
    logger.info({ route: 'sendWhatsAppTextMessage', to: cleanTo, messageId }, 'WhatsApp reply delivered to Meta API')
    return { ok: true, messageId }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error({ route: 'sendWhatsAppTextMessage', to: cleanTo, err: msg }, 'Exception sending WhatsApp message')
    return { ok: false, error: msg }
  }
}
