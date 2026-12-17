import { NextRequest, NextResponse } from 'next/server'
import { env } from '@/env'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { recordWhatsAppActivity } from '@/lib/data/elders'
import { sendWhatsAppDailyCheckin } from '@/lib/whatsapp/meta-client'
import { generateDailyCheckinPrompt, type ElderMedicalContext } from '@/lib/whatsapp/gemini-extractor'
import { apiError } from '@/lib/api-helpers'

function getLocalClock(timezone: string): { dateKey: string; hhmm: string } {
  try {
    const now = new Date()
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
    const hhmm = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now)
    return { dateKey, hhmm }
  } catch {
    const now = new Date()
    return {
      dateKey: now.toISOString().slice(0, 10),
      hhmm: now.toISOString().slice(11, 16),
    }
  }
}

function getDateKeyInTz(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

async function buildCheckinContext(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  elderId: string,
  elderName: string,
  caregiverId: string
): Promise<ElderMedicalContext> {
  const [caregiverRes, reportsRes, labsRes, medsRes, condsRes] = await Promise.all([
    admin.from('users').select('first_name, last_name, email').eq('id', caregiverId).maybeSingle(),
    admin.from('reports').select('title, ai_summary').eq('patient_id', elderId).order('created_at', { ascending: false }).limit(3),
    admin.from('lab_results').select('test_name, value, unit, flag').eq('patient_id', elderId).neq('flag', 'normal').order('created_at', { ascending: false }).limit(5),
    admin.from('medications').select('name, dose, frequency').eq('patient_id', elderId).eq('status', 'active').limit(5),
    admin.from('conditions').select('name, status').eq('patient_id', elderId).limit(5),
  ])

  const caregiverName =
    [caregiverRes.data?.first_name, caregiverRes.data?.last_name].filter(Boolean).join(' ') ||
    caregiverRes.data?.email ||
    'your family caregiver'

  return {
    elderName,
    caregiverName,
    isFirstInteraction: false,
    recentReports: (reportsRes.data || []).map((r) => `- ${r.title}: ${r.ai_summary || 'Summary saved'}`),
    recentLabs: (labsRes.data || []).map((l) => `- ${l.test_name}: ${l.value ?? 'N/A'} ${l.unit || ''} (${l.flag || 'abnormal'})`),
    activeMedications: (medsRes.data || []).map((m) => `- ${m.name} ${m.dose || ''} ${m.frequency || ''}`.trim()),
    conditions: (condsRes.data || []).map((c) => `- ${c.name} (${c.status || 'active'})`),
    recentConversation: [],
  }
}

async function sendCheckinForElder(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  elder: {
    id: string
    elder_id: string
    caregiver_id: string
    name: string
    phone_number: string
  }
) {
  const ctx = await buildCheckinContext(admin, elder.elder_id, elder.name, elder.caregiver_id)
  const messageText = await generateDailyCheckinPrompt(ctx)

  const sendRes = await sendWhatsAppDailyCheckin({
    recipientPhone: elder.phone_number,
    elderName: elder.name,
    messageText,
  })

  if (sendRes.ok) {
    await admin
      .from('elders')
      .update({ last_checkin_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', elder.id)
  }

  await recordWhatsAppActivity({
    elderRecordId: elder.id,
    elderId: elder.elder_id,
    caregiverId: elder.caregiver_id,
    direction: 'outbound',
    kind: 'daily_checkin',
    body: messageText,
    provider: sendRes.provider || null,
    providerMessageId: sendRes.messageId || null,
    status: sendRes.ok ? 'sent' : 'failed',
    errorMessage: sendRes.ok ? null : sendRes.error || 'Delivery failed',
  })

  return {
    elderId: elder.id,
    name: elder.name,
    ok: sendRes.ok,
    provider: sendRes.provider,
    error: sendRes.error,
    errorCode: sendRes.errorCode,
    messageText,
  }
}

// Cron entrypoint (GET): iterates accepted elders due for their daily AI check-in
export async function GET(req: NextRequest) {
  const secret = (process.env.CRON_SECRET || env.CRON_SECRET || '').trim()
  const authHeader = req.headers.get('authorization') || ''
  const isVercelCron = req.headers.get('x-vercel-cron') === '1'

  const authorized =
    (secret && secret !== 'placeholder' && authHeader === `Bearer ${secret}`) ||
    (isVercelCron && (!secret || secret === 'placeholder'))

  if (!authorized) {
    return apiError('Unauthorized cron trigger', 401)
  }

  try {
    const admin = createAdminSupabaseClient()
    const { data: elders, error } = await admin
      .from('elders')
      .select('id, elder_id, caregiver_id, name, phone_number, timezone, daily_checkin_time, last_checkin_sent_at')
      .eq('consent_status', 'accepted')
      .eq('daily_checkin_enabled', true)

    if (error) {
      return apiError(error.message, 500)
    }

    const results = []
    for (const elder of elders || []) {
      const tz = elder.timezone || 'Asia/Kolkata'
      const { dateKey, hhmm } = getLocalClock(tz)
      const targetTime = elder.daily_checkin_time || '09:00'
      const alreadySentToday = elder.last_checkin_sent_at
        ? getDateKeyInTz(elder.last_checkin_sent_at, tz) === dateKey
        : false

      if (alreadySentToday || hhmm < targetTime) {
        continue
      }

      const outcome = await sendCheckinForElder(admin, elder)
      results.push(outcome)
    }

    logger.info({ route: '/api/cron/daily-checkins:GET', processed: results.length }, 'Daily check-in cron completed')
    return NextResponse.json({ ok: true, processed: results.length, results })
  } catch (err) {
    logger.error({ route: '/api/cron/daily-checkins:GET', err: err instanceof Error ? err.message : String(err) }, 'Cron failure')
    return apiError('Failed to execute daily check-ins', 500)
  }
}

// Caregiver manual trigger (POST): lets a caregiver immediately send a CareDesk AI check-in to a connected elder
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const body = (await req.json().catch(() => ({}))) as { elderRecordId?: string }
    if (!body.elderRecordId) {
      return apiError('elderRecordId is required', 400)
    }

    const admin = createAdminSupabaseClient()
    const { data: elder, error } = await admin
      .from('elders')
      .select('id, elder_id, caregiver_id, name, phone_number, consent_status')
      .eq('id', body.elderRecordId)
      .eq('caregiver_id', user.id)
      .maybeSingle()

    if (error || !elder) {
      return apiError('Connected elder not found', 404)
    }

    if (elder.consent_status !== 'accepted') {
      return apiError('Elder must reply YES to connect on WhatsApp before receiving daily AI check-ins.', 400)
    }

    const outcome = await sendCheckinForElder(admin, elder)
    return NextResponse.json({ ok: outcome.ok, outcome })
  } catch (err) {
    logger.error({ route: '/api/cron/daily-checkins:POST', err: err instanceof Error ? err.message : String(err) }, 'Manual check-in failed')
    return apiError(err instanceof Error ? err.message : 'Failed to send check-in')
  }
}
