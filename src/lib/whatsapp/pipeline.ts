import 'server-only'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { getElderByPhone } from '@/lib/data/elders'
import { getMetaMediaMetadata, downloadMetaMediaBinary, sendWhatsAppTextMessage } from './meta-client'
import { extractWhatsAppContent, type WhatsAppGeminiExtraction } from './gemini-extractor'
import { regenerateAnalyticsForUser } from '@/lib/data/analytics'
import {
  normalizePhoneNumber,
  sanitizeFileName,
  checkSymptomAbnormalCorrelation,
  type CorrelationResult,
} from './utils'

export { checkSymptomAbnormalCorrelation }
export type { CorrelationResult }

export interface WhatsAppMessagePayload {
  from: string
  id: string
  timestamp: string
  type: string
  text?: { body: string }
  image?: { id: string; mime_type?: string; caption?: string; sha256?: string }
  document?: { id: string; filename?: string; mime_type?: string; caption?: string; sha256?: string }
  audio?: { id: string; mime_type?: string; voice?: boolean }
}

export interface IngestionContext {
  senderPhone: string
  message: WhatsAppMessagePayload
  contactName?: string
  metadata?: { display_phone_number?: string; phone_number_id?: string }
}

export async function processIncomingWhatsAppMessage(context: IngestionContext): Promise<{
  success: boolean
  status: string
  elderReplySent?: boolean
  reportId?: string
  error?: string
}> {
  const { senderPhone, message } = context
  const cleanPhone = normalizePhoneNumber(senderPhone)

  logger.info({ route: 'processIncomingWhatsAppMessage', senderPhone: cleanPhone, type: message.type }, 'Starting WhatsApp message processing')

  const elder = await getElderByPhone(senderPhone)

  if (!elder) {
    logger.warn({ route: 'processIncomingWhatsAppMessage', phone: cleanPhone }, 'Sender phone not linked to any elder')
    const unlinkedNotice =
      'Namaste! This phone number is not linked to an elder profile in CareDesk yet. Please ask your family caregiver to add your phone number in their CareDesk dashboard so we can track your health records and vitals.'
    await sendWhatsAppTextMessage(cleanPhone, unlinkedNotice)
    return { success: true, status: 'unlinked_phone_notified', elderReplySent: true }
  }

  logger.info({ route: 'processIncomingWhatsAppMessage', elderId: elder.elder_id, caregiverId: elder.caregiver_id, elderName: elder.name }, 'Elder authenticated via phone number')

  const admin = createAdminSupabaseClient()
  let mediaBuffer: Buffer | undefined
  let mimeType = 'text/plain'
  let fileName = `message-${Date.now()}.txt`
  let caption = ''
  let textContent = ''
  let storageFilePath = ''
  let fileUrl = ''

  if (message.type === 'text') {
    textContent = message.text?.body || ''
  } else if (message.type === 'image' && message.image?.id) {
    const meta = await getMetaMediaMetadata(message.image.id)
    mimeType = meta.mime_type || message.image.mime_type || 'image/jpeg'
    caption = message.image.caption || ''
    fileName = `photo-${Date.now()}.jpg`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else if (message.type === 'document' && message.document?.id) {
    const meta = await getMetaMediaMetadata(message.document.id)
    mimeType = meta.mime_type || message.document.mime_type || 'application/pdf'
    caption = message.document.caption || ''
    fileName = message.document.filename || `report-${Date.now()}.pdf`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else if (message.type === 'audio' && message.audio?.id) {
    const meta = await getMetaMediaMetadata(message.audio.id)
    mimeType = meta.mime_type || message.audio.mime_type || 'audio/ogg'
    fileName = `voicenote-${Date.now()}.ogg`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else {
    const reply = 'Thank you! We received your message. For medical tracking, please send lab report photos, PDFs, text, or voice notes.'
    await sendWhatsAppTextMessage(cleanPhone, reply)
    return { success: true, status: 'unsupported_type_acknowledged', elderReplySent: true }
  }

  if (mediaBuffer) {
    storageFilePath = `${elder.elder_id}/whatsapp/${Date.now()}-${sanitizeFileName(fileName)}`
    const { error: uploadError } = await admin.storage
      .from('reports')
      .upload(storageFilePath, mediaBuffer, { contentType: mimeType, upsert: false })

    if (uploadError) {
      logger.error({ route: 'processIncomingWhatsAppMessage', err: uploadError.message }, 'Failed to upload WhatsApp file to Supabase storage')
    } else {
      const { data: signedData } = await admin.storage
        .from('reports')
        .createSignedUrl(storageFilePath, 60 * 60 * 24 * 365)
      fileUrl = signedData?.signedUrl || ''
    }
  }

  let extraction: WhatsAppGeminiExtraction
  try {
    extraction = await extractWhatsAppContent({ text: textContent, mediaBuffer, mimeType, caption })
  } catch (err) {
    logger.error({ route: 'processIncomingWhatsAppMessage', err: err instanceof Error ? err.message : String(err) }, 'Gemini extraction failed')
    extraction = {
      entry_type: 'general_chat',
      summary: `WhatsApp ${message.type} received from ${elder.name}.`,
      metrics: [],
      symptoms_mentioned: [],
      elder_reply: 'Aapka sandesh mil gaya hai. Aapke caregiver ko update kar diya gaya hai.',
    }
  }

  const reportTitle = `WhatsApp ${extraction.entry_type.replace('_', ' ').toUpperCase()} - ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
  const { data: reportRecord, error: reportInsertErr } = await admin
    .from('reports')
    .insert({
      patient_id: elder.elder_id,
      title: reportTitle,
      file_path: storageFilePath || `whatsapp/text-${Date.now()}`,
      mime_type: mimeType,
      ai_summary: extraction.summary,
      status: 'ready',
    })
    .select('id')
    .single()

  const reportId = reportRecord?.id
  if (reportInsertErr) {
    logger.error({ route: 'processIncomingWhatsAppMessage', err: reportInsertErr.message }, 'Error saving report record')
  }

  if (reportId && extraction.metrics && extraction.metrics.length > 0) {
    const labRows = extraction.metrics
      .filter((m) => m.test_name && m.test_name.trim())
      .map((m) => ({
        report_id: reportId,
        patient_id: elder.elder_id,
        test_name: m.test_name.trim(),
        value: typeof m.value === 'number' && Number.isFinite(m.value) ? m.value : null,
        unit: m.unit || null,
        flag: m.status || 'unclear',
        test_date: new Date().toISOString(),
      }))

    if (labRows.length > 0) {
      const { error: labsErr } = await admin.from('lab_results').insert(labRows)
      if (labsErr) logger.error({ route: 'processIncomingWhatsAppMessage', err: labsErr.message }, 'Error saving lab results')
    }
  }

  const { data: pastAbnormalLabs } = await admin
    .from('lab_results')
    .select('test_name, flag, value, unit')
    .eq('patient_id', elder.elder_id)
    .neq('flag', 'normal')
    .not('flag', 'is', null)
    .order('created_at', { ascending: false })
    .limit(30)

  const correlation = checkSymptomAbnormalCorrelation(
    extraction.symptoms_mentioned,
    pastAbnormalLabs || []
  )

  if (correlation.isCorrelated) {
    await admin.from('notifications').insert({
      user_id: elder.caregiver_id,
      type: 'critical_alert',
      title: `CRITICAL ALERT: Correlated Symptoms for ${elder.name}`,
      body: `Elder sent a WhatsApp message reporting: "${extraction.symptoms_mentioned.join(', ')}". This correlates with prior abnormal test readings (${correlation.correlatedTests.join(', ')}). Summary: ${extraction.summary}. Please check on them immediately.`,
    })
  } else if (extraction.symptoms_mentioned.length > 0) {
    await admin.from('notifications').insert({
      user_id: elder.caregiver_id,
      type: 'critical_ai_alert',
      title: `Health Note from ${elder.name} on WhatsApp`,
      body: `Elder reported symptoms: "${extraction.symptoms_mentioned.join(', ')}". Summary: ${extraction.summary}.`,
    })
  } else if (extraction.entry_type === 'lab_report' || extraction.entry_type === 'prescription') {
    await admin.from('notifications').insert({
      user_id: elder.caregiver_id,
      type: 'health_alert',
      title: `New ${extraction.entry_type.replace('_', ' ')} from ${elder.name}`,
      body: `Elder uploaded a ${extraction.entry_type.replace('_', ' ')} via WhatsApp. ${extraction.summary}`,
    })
  }

  await regenerateAnalyticsForUser(elder.elder_id).catch((err) => {
    logger.warn({ route: 'processIncomingWhatsAppMessage', err: String(err) }, 'Analytics regeneration non-fatal warning')
  })

  const userContent = textContent || caption || `[WhatsApp ${extraction.entry_type} upload${fileUrl ? `: ${fileUrl}` : ''}]`
  try {
    await admin.from('chat_messages').insert([
      { user_id: elder.elder_id, patient_id: elder.elder_id, role: 'user', content: userContent },
      { user_id: elder.elder_id, patient_id: elder.elder_id, role: 'assistant', content: extraction.elder_reply },
    ])
  } catch (chatErr) {
    logger.warn({ route: 'processIncomingWhatsAppMessage', err: String(chatErr) }, 'Chat message recording non-fatal error')
  }

  const sendRes = await sendWhatsAppTextMessage(cleanPhone, extraction.elder_reply)

  logger.info({
    route: 'processIncomingWhatsAppMessage',
    cleanPhone,
    elderReply: extraction.elder_reply,
    sendOk: sendRes.ok,
    reportId,
    correlated: correlation.isCorrelated,
  }, 'Completed WhatsApp message processing')

  return { success: true, status: 'completed', elderReplySent: sendRes.ok, reportId }
}
