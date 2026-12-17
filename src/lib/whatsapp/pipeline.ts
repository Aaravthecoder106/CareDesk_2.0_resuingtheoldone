import 'server-only'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { getElderByPhone, handleElderConsentResponse, recordWhatsAppActivity } from '@/lib/data/elders'
import { getMetaMediaMetadata, downloadMetaMediaBinary, sendWhatsAppTextMessage } from './meta-client'
import { downloadOpenWAMedia } from './openwa-client'
import { extractWhatsAppContent, type ElderMedicalContext, type WhatsAppGeminiExtraction } from './gemini-extractor'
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
  chatId?: string
  caption?: string
  text?: { body: string }
  button?: { payload?: string; text?: string }
  interactive?: {
    type?: string
    button_reply?: { id?: string; title?: string }
    list_reply?: { id?: string; title?: string }
  }
  image?: { id: string; mime_type?: string; caption?: string; sha256?: string }
  document?: { id: string; filename?: string; mime_type?: string; caption?: string; sha256?: string }
  audio?: { id: string; mime_type?: string; voice?: boolean }
  directMedia?: {
    buffer?: Buffer
    mimeType: string
    filename?: string
    openwaSessionId?: string
    openwaMessageId?: string
  }
}

export interface IngestionContext {
  senderPhone: string
  message: WhatsAppMessagePayload
  contactName?: string
  metadata?: { display_phone_number?: string; phone_number_id?: string }
  skipOutboundSend?: boolean
}

function extractConsentSignalText(message: WhatsAppMessagePayload): string {
  return (
    message.interactive?.button_reply?.id ||
    message.interactive?.button_reply?.title ||
    message.interactive?.list_reply?.id ||
    message.interactive?.list_reply?.title ||
    message.button?.payload ||
    message.button?.text ||
    message.text?.body ||
    message.caption ||
    ''
  ).trim()
}

function parseConsentDecision(raw: string): 'yes' | 'no' | null {
  const cleaned = raw.trim().toLowerCase()
  if (!cleaned) return null
  if (
    ['consent_yes', 'yes', 'y', 'haan', 'han', 'ha', 'ji', 'ok', 'okay', 'accept', 'connect', 'yes, connect', 'yes connect', '👍'].includes(
      cleaned
    ) ||
    /^yes\b/i.test(cleaned)
  ) {
    return 'yes'
  }
  if (
    ['consent_no', 'no', 'n', 'nahi', 'na', 'nope', 'decline', 'reject', 'stop', 'no, decline', 'no decline', '👎'].includes(
      cleaned
    ) ||
    /^no\b/i.test(cleaned)
  ) {
    return 'no'
  }
  return null
}

async function loadElderMedicalContext(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  elderId: string,
  elderName: string,
  caregiverId: string
): Promise<ElderMedicalContext> {
  const [caregiverRes, reportsRes, labsRes, medsRes, condsRes, chatRes] = await Promise.all([
    admin
      .from('users')
      .select('first_name, last_name, email')
      .eq('id', caregiverId)
      .maybeSingle(),
    admin
      .from('reports')
      .select('title, ai_summary, created_at')
      .eq('patient_id', elderId)
      .eq('status', 'ready')
      .order('created_at', { ascending: false })
      .limit(10),
    admin
      .from('lab_results')
      .select('test_name, value, unit, flag, test_date')
      .eq('patient_id', elderId)
      .order('created_at', { ascending: false })
      .limit(25),
    admin
      .from('medications')
      .select('name, dose, frequency')
      .eq('patient_id', elderId)
      .eq('status', 'active'),
    admin
      .from('conditions')
      .select('name, status')
      .eq('patient_id', elderId),
    admin
      .from('chat_messages')
      .select('role, content')
      .eq('patient_id', elderId)
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  const caregiverName =
    [caregiverRes.data?.first_name, caregiverRes.data?.last_name].filter(Boolean).join(' ') ||
    caregiverRes.data?.email ||
    'Your family caregiver'

  const recentChats = chatRes.data || []

  return {
    elderName,
    caregiverName,
    isFirstInteraction: recentChats.length === 0,
    recentReports: (reportsRes.data || []).map((r) => `- ${r.title}: ${r.ai_summary || 'No summary'}`),
    recentLabs: (labsRes.data || []).map((l) => `- ${l.test_name}: ${l.value ?? 'N/A'} ${l.unit || ''} (${l.flag || 'normal'})`),
    activeMedications: (medsRes.data || []).map((m) => `- ${m.name} ${m.dose || ''} ${m.frequency || ''}`.trim()),
    conditions: (condsRes.data || []).map((c) => `- ${c.name} (${c.status || 'active'})`),
    recentConversation: [...recentChats].reverse().map((c) => `${c.role === 'user' ? 'Elder' : 'CareDesk AI'}: ${c.content}`),
  }
}

export async function processIncomingWhatsAppMessage(context: IngestionContext): Promise<{
  success: boolean
  status: string
  elderReplySent?: boolean
  elderReply?: string
  reportId?: string
  error?: string
}> {
  const { senderPhone, message } = context
  const cleanPhone = normalizePhoneNumber(senderPhone)
  const replyTarget = message.chatId || cleanPhone

  logger.info({ route: 'processIncomingWhatsAppMessage', senderPhone: cleanPhone, replyTarget, type: message.type }, 'Starting WhatsApp message processing')

  const elder = await getElderByPhone(senderPhone)

  if (!elder) {
    logger.warn({ route: 'processIncomingWhatsAppMessage', phone: cleanPhone }, 'Sender phone not linked to any elder')
    const unlinkedNotice =
      'Namaste! This phone number is not linked to an elder profile in CareDesk yet. Please ask your family caregiver to add your phone number in their CareDesk dashboard so we can send you a connection request.'
    const sendRes = context.skipOutboundSend
      ? { ok: true }
      : await sendWhatsAppTextMessage(replyTarget, unlinkedNotice)
    return { success: true, status: 'unlinked_phone_notified', elderReplySent: sendRes.ok, elderReply: unlinkedNotice }
  }

  logger.info(
    {
      route: 'processIncomingWhatsAppMessage',
      elderId: elder.elder_id,
      caregiverId: elder.caregiver_id,
      elderName: elder.name,
      consentStatus: elder.consent_status,
    },
    'Elder matched via phone number'
  )

  const admin = createAdminSupabaseClient()
  const signalText = extractConsentSignalText(message)
  const decision = parseConsentDecision(signalText)

  // Fetch caregiver name once for consent messages
  const { data: caregiverRow } = await admin
    .from('users')
    .select('first_name, last_name, email')
    .eq('id', elder.caregiver_id)
    .maybeSingle()

  const caregiverName =
    [caregiverRow?.first_name, caregiverRow?.last_name].filter(Boolean).join(' ') ||
    caregiverRow?.email ||
    'your family caregiver'

  // Handle interactive Yes/No WhatsApp consent gate
  if (elder.consent_status === 'pending' || (elder.consent_status === 'declined' && decision === 'yes')) {
    if (decision === 'yes') {
      const acceptedReply =
        `Namaste ${elder.name}! Thank you for confirming.\n\n` +
        `You are now connected with ${caregiverName} on CareDesk. You can send photos or PDFs of lab reports, prescriptions, voice notes, or ask health questions right here anytime. CareDesk AI will also check in with you daily!`

      await handleElderConsentResponse({
        elder,
        accepted: true,
        rawReply: signalText || 'YES',
        replyMessage: acceptedReply,
      })

      const sendRes = context.skipOutboundSend
        ? { ok: true }
        : await sendWhatsAppTextMessage(replyTarget, acceptedReply)

      return {
        success: true,
        status: 'consent_accepted',
        elderReplySent: sendRes.ok,
        elderReply: acceptedReply,
      }
    }

    if (decision === 'no') {
      const declinedReply =
        `Understood, ${elder.name}. We have declined the connection request from ${caregiverName} and will not save any messages from this number.`

      await handleElderConsentResponse({
        elder,
        accepted: false,
        rawReply: signalText || 'NO',
        replyMessage: declinedReply,
      })

      const sendRes = context.skipOutboundSend
        ? { ok: true }
        : await sendWhatsAppTextMessage(replyTarget, declinedReply)

      return {
        success: true,
        status: 'consent_declined',
        elderReplySent: sendRes.ok,
        elderReply: declinedReply,
      }
    }

    const promptReply =
      `Namaste ${elder.name}! ${caregiverName} wants to connect with you on CareDesk to help track your health reports and daily check-ins.\n\n` +
      `Please reply *YES* to connect or *NO* to decline before sending reports.`

    await admin
      .from('elders')
      .update({ last_inbound_at: new Date().toISOString() })
      .eq('id', elder.id)

    const sendRes = context.skipOutboundSend
      ? { ok: true }
      : await sendWhatsAppTextMessage(replyTarget, promptReply)

    return {
      success: true,
      status: 'consent_prompt_resent',
      elderReplySent: sendRes.ok,
      elderReply: promptReply,
    }
  }

  if (elder.consent_status === 'declined') {
    const declinedNotice =
      `Hi ${elder.name}, your CareDesk connection is currently paused because you previously declined the request. Reply *YES* anytime to connect with ${caregiverName}, or ask them to resend an invitation.`
    const sendRes = context.skipOutboundSend
      ? { ok: true }
      : await sendWhatsAppTextMessage(replyTarget, declinedNotice)
    return {
      success: true,
      status: 'consent_declined_blocked',
      elderReplySent: sendRes.ok,
      elderReply: declinedNotice,
    }
  }

  // Update last inbound timestamp for accepted elders
  await admin
    .from('elders')
    .update({ last_inbound_at: new Date().toISOString() })
    .eq('id', elder.id)

  let mediaBuffer: Buffer | undefined
  let mimeType = 'text/plain'
  let fileName = `message-${Date.now()}.txt`
  let caption = message.caption || ''
  let textContent = ''
  let storageFilePath = ''
  let fileUrl = ''

  if (message.type === 'text' || message.type === 'button' || message.type === 'interactive') {
    textContent = signalText
  } else if (message.directMedia && ['image', 'document', 'audio', 'voice'].includes(message.type)) {
    mimeType = message.directMedia.mimeType
    const ext = mimeType.includes('pdf') ? 'pdf' : mimeType.includes('png') ? 'png' : mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('ogg') ? 'ogg' : 'bin'
    fileName = message.directMedia.filename || `${message.type}-${Date.now()}.${ext}`
    if (message.directMedia.buffer) {
      mediaBuffer = message.directMedia.buffer
    } else if (message.directMedia.openwaSessionId && message.directMedia.openwaMessageId) {
      const downloaded = await downloadOpenWAMedia(
        message.directMedia.openwaSessionId,
        message.chatId || message.from,
        message.directMedia.openwaMessageId
      )
      mediaBuffer = downloaded.buffer
      if (downloaded.contentType && downloaded.contentType !== 'application/octet-stream') {
        mimeType = downloaded.contentType
      }
    }
  } else if (message.type === 'image' && message.image?.id) {
    const meta = await getMetaMediaMetadata(message.image.id)
    mimeType = meta.mime_type || message.image.mime_type || 'image/jpeg'
    caption = message.image.caption || caption
    fileName = `photo-${Date.now()}.jpg`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else if (message.type === 'document' && message.document?.id) {
    const meta = await getMetaMediaMetadata(message.document.id)
    mimeType = meta.mime_type || message.document.mime_type || 'application/pdf'
    caption = message.document.caption || caption
    fileName = message.document.filename || `report-${Date.now()}.pdf`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else if ((message.type === 'audio' || message.type === 'voice') && message.audio?.id) {
    const meta = await getMetaMediaMetadata(message.audio.id)
    mimeType = meta.mime_type || message.audio.mime_type || 'audio/ogg'
    fileName = `voicenote-${Date.now()}.ogg`
    mediaBuffer = await downloadMetaMediaBinary(meta.url)
  } else {
    const reply = 'Thank you! We received your message. You can send lab report photos, PDFs, voice notes, or text questions anytime.'
    const sendRes = context.skipOutboundSend
      ? { ok: true }
      : await sendWhatsAppTextMessage(replyTarget, reply)
    return { success: true, status: 'unsupported_type_acknowledged', elderReplySent: sendRes.ok, elderReply: reply }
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

  const medicalContext = await loadElderMedicalContext(admin, elder.elder_id, elder.name, elder.caregiver_id)

  let extraction: WhatsAppGeminiExtraction
  try {
    extraction = await extractWhatsAppContent({
      text: textContent,
      mediaBuffer,
      mimeType,
      caption,
      medicalContext,
    })
  } catch (err) {
    logger.error({ route: 'processIncomingWhatsAppMessage', err: err instanceof Error ? err.message : String(err) }, 'Gemini extraction failed')
    extraction = {
      entry_type: 'general_chat',
      summary: `WhatsApp ${message.type} received from ${elder.name}.`,
      metrics: [],
      medications: [],
      conditions: [],
      symptoms_mentioned: [],
      elder_reply: `Namaste ${elder.name}! Your caregiver ${medicalContext.caregiverName} is connected on CareDesk, and your message has been received.`,
    }
  }

  const shouldCreateReport =
    !!mediaBuffer ||
    extraction.entry_type === 'lab_report' ||
    extraction.entry_type === 'prescription' ||
    extraction.entry_type === 'symptom_note' ||
    (extraction.metrics && extraction.metrics.length > 0)

  let reportId: string | undefined

  if (shouldCreateReport) {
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

    reportId = reportRecord?.id
    if (reportInsertErr) {
      logger.error({ route: 'processIncomingWhatsAppMessage', err: reportInsertErr.message }, 'Error saving report record')
    }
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

  if (extraction.medications && extraction.medications.length > 0) {
    const { data: existingMeds } = await admin
      .from('medications')
      .select('name')
      .eq('patient_id', elder.elder_id)
    const haveMeds = new Set((existingMeds || []).map((m) => m.name.toLowerCase()))
    const freshMeds = extraction.medications.filter((m) => m.name && !haveMeds.has(m.name.toLowerCase()))
    if (freshMeds.length > 0) {
      await admin.from('medications').insert(
        freshMeds.map((m) => ({
          patient_id: elder.elder_id,
          name: m.name.trim(),
          dose: m.dose || null,
          frequency: m.frequency || null,
          status: 'active',
        }))
      )
    }
  }

  if (extraction.conditions && extraction.conditions.length > 0) {
    const { data: existingConds } = await admin
      .from('conditions')
      .select('name')
      .eq('patient_id', elder.elder_id)
    const haveConds = new Set((existingConds || []).map((c) => c.name.toLowerCase()))
    const freshConds = extraction.conditions.filter((c) => c.name && !haveConds.has(c.name.toLowerCase()))
    if (freshConds.length > 0) {
      await admin.from('conditions').insert(
        freshConds.map((c) => ({
          patient_id: elder.elder_id,
          name: c.name.trim(),
          status: c.status || 'active',
        }))
      )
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

  if (shouldCreateReport || extraction.medications.length > 0 || extraction.conditions.length > 0) {
    await regenerateAnalyticsForUser(elder.elder_id).catch((err) => {
      logger.warn({ route: 'processIncomingWhatsAppMessage', err: String(err) }, 'Analytics regeneration non-fatal warning')
    })
  }

  const userContent = textContent || caption || `[WhatsApp ${extraction.entry_type} upload${fileUrl ? `: ${fileUrl}` : ''}]`
  try {
    await admin.from('chat_messages').insert([
      { user_id: elder.elder_id, patient_id: elder.elder_id, role: 'user', content: userContent },
      { user_id: elder.elder_id, patient_id: elder.elder_id, role: 'assistant', content: extraction.elder_reply },
    ])
  } catch (chatErr) {
    logger.warn({ route: 'processIncomingWhatsAppMessage', err: String(chatErr) }, 'Chat message recording non-fatal error')
  }

  const sendRes = context.skipOutboundSend
    ? { ok: true }
    : await sendWhatsAppTextMessage(replyTarget, extraction.elder_reply)

  await recordWhatsAppActivity({
    elderRecordId: elder.id,
    elderId: elder.elder_id,
    caregiverId: elder.caregiver_id,
    direction: 'inbound',
    kind: shouldCreateReport ? 'report_ingest' : 'ai_reply',
    body: userContent,
    status: 'received',
  })

  await recordWhatsAppActivity({
    elderRecordId: elder.id,
    elderId: elder.elder_id,
    caregiverId: elder.caregiver_id,
    direction: 'outbound',
    kind: 'ai_reply',
    body: extraction.elder_reply,
    status: sendRes.ok || context.skipOutboundSend ? 'sent' : 'failed',
  })

  logger.info({
    route: 'processIncomingWhatsAppMessage',
    cleanPhone,
    replyTarget,
    elderReply: extraction.elder_reply,
    sendOk: sendRes.ok,
    reportId,
    correlated: correlation.isCorrelated,
  }, 'Completed WhatsApp message processing')

  return { success: true, status: 'completed', elderReplySent: sendRes.ok, elderReply: extraction.elder_reply, reportId }
}
