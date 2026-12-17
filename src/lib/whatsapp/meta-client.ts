import 'server-only'
import { env } from '@/env'
import { logger } from '@/lib/logger'
import { isOpenWAConfigured, sendOpenWATextMessage } from './openwa-client'
import { isTwilioConfigured, sendTwilioWhatsAppMessage } from './twilio-client'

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
  if (isOpenWAConfigured()) {
    return sendOpenWATextMessage(recipientPhone, messageText)
  }

  if (isTwilioConfigured()) {
    return sendTwilioWhatsAppMessage(recipientPhone, messageText)
  }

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

export async function sendWhatsAppTemplateMessage(
  recipientPhone: string,
  templateName: string = 'hello_world',
  languageCode: string = 'en_US'
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_PHONE_NUMBER_ID

  if (!token || token === 'placeholder' || !phoneNumberId || phoneNumberId === 'placeholder') {
    return { ok: false, error: 'WhatsApp credentials not configured' }
  }

  const cleanTo = recipientPhone.replace(/\D/g, '')
  const endpoint = `${META_GRAPH_BASE_URL}/${encodeURIComponent(phoneNumberId)}/messages`

  const payload = {
    messaging_product: 'whatsapp',
    to: cleanTo,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
    },
  }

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
      logger.error({ route: 'sendWhatsAppTemplateMessage', status: res.status, errorText, to: cleanTo }, 'Meta template send failed')
      return { ok: false, error: errorText }
    }

    const data = (await res.json()) as SendWhatsAppMessageResponse
    const messageId = data.messages?.[0]?.id
    logger.info({ route: 'sendWhatsAppTemplateMessage', to: cleanTo, templateName, messageId }, 'WhatsApp template delivered to Meta API')
    return { ok: true, messageId }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendWhatsAppWelcomeGreeting(params: {
  recipientPhone: string
  elderName: string
  caregiverName: string
}): Promise<{ textOk: boolean; templateOk: boolean }> {
  const greetingText =
    `Namaste ${params.elderName}! Welcome to CareDesk.\n\n` +
    `${params.caregiverName} has connected as your Caregiver to help look after your health.\n\n` +
    `You don't need any app or login—just reply here on WhatsApp anytime to:\n` +
    `- Send photos or PDFs of your lab reports & prescriptions\n` +
    `- Send voice notes or text about how you are feeling\n` +
    `- Ask health or medication questions\n\n` +
    `Reply "Hi" or send your first report to get started!`

  if (isOpenWAConfigured()) {
    const res = await sendOpenWATextMessage(params.recipientPhone, greetingText)
    return { textOk: res.ok, templateOk: res.ok }
  }

  if (isTwilioConfigured()) {
    const res = await sendTwilioWhatsAppMessage(params.recipientPhone, greetingText)
    return { textOk: res.ok, templateOk: res.ok }
  }

  const templateRes = await sendWhatsAppTemplateMessage(params.recipientPhone, 'hello_world', 'en_US')
  const textRes = await sendWhatsAppTextMessage(params.recipientPhone, greetingText)

  return { textOk: textRes.ok, templateOk: templateRes.ok }
}
