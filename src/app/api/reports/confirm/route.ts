import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { regenerateAnalyticsForUser } from '@/lib/data/analytics'
import { apiError } from '@/lib/api-helpers'
import { logAudit, requestIp } from '@/lib/data/audit'

const correctionItemSchema = z.object({
  id: z.string().min(1),
  value: z.number().nullable(),
  unit: z.string().max(40).nullable().optional(),
  flag: z.enum(['normal', 'high', 'low', 'critical']).nullable().optional(),
})

const confirmSchema = z.object({
  reportId: z.string().uuid(),
  action: z.enum(['confirm', 'reject']),
  corrections: z.array(correctionItemSchema).max(100).optional(),
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function dbAdmin(): any {
  return createAdminSupabaseClient()
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function dbUntyped(client: unknown): any {
  return client
}

/**
 * GET /api/reports/confirm?reportId=<uuid>
 * Fetch extracted lab readings and confirmation status for human review.
 */
export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const reportId = req.nextUrl.searchParams.get('reportId')
    if (!reportId) return apiError('Missing reportId', 400)

    const { data: report } = await dbUntyped(supabase)
      .from('reports')
      .select('id, patient_id, title, ai_summary, confirmation_status, ai_confidence, needs_review, confirmed_at')
      .eq('id', reportId)
      .eq('patient_id', user.id)
      .maybeSingle()

    if (!report) {
      return apiError('Report not found', 404)
    }

    const admin = dbAdmin()

    const { data: labs } = await admin
      .from('lab_results')
      .select('id, test_name, value, unit, flag, ai_confidence, confirmation_status')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true })

    return NextResponse.json({
      report,
      labResults: labs || [],
    })
  } catch (err) {
    return apiError(err instanceof Error ? err.message : 'Failed to load review data', 500)
  }
}

/**
 * POST /api/reports/confirm
 * Human-in-the-loop gate: caregivers ONLY receive critical/abnormal alerts
 * AFTER the patient confirms (or edits and confirms) the AI-extracted values.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const parsed = confirmSchema.safeParse(await req.json())
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid confirmation payload', 400)
    }

    const { reportId, action, corrections } = parsed.data
    // Verify ownership via RLS-scoped authenticated client first (defense-in-depth)
    const { data: report } = await dbUntyped(supabase)
      .from('reports')
      .select('id, patient_id, title, confirmation_status')
      .eq('id', reportId)
      .eq('patient_id', user.id)
      .maybeSingle()

    if (!report) {
      return apiError('Report not found', 404)
    }

    const admin = dbAdmin()

    const now = new Date().toISOString()

    if (action === 'reject') {
      await admin
        .from('reports')
        .update({
          confirmation_status: 'rejected',
          needs_review: false,
          confirmed_at: now,
          confirmed_by: user.id,
        })
        .eq('id', reportId)

      await admin
        .from('lab_results')
        .update({ confirmation_status: 'rejected' })
        .eq('report_id', reportId)

      await logAudit({
        actorId: user.id,
        action: 'UPDATE',
        table: 'reports',
        recordId: reportId,
        ip: requestIp(req),
      })

      return NextResponse.json({ ok: true, status: 'rejected', alertsSent: 0 })
    }

    // Apply any human edits first
    let hasCorrections = false
    if (corrections && corrections.length > 0) {
      for (const c of corrections) {
        const patch: Record<string, unknown> = {
          value: c.value,
          confirmation_status: 'corrected',
        }
        if (c.unit !== undefined) patch.unit = c.unit
        if (c.flag !== undefined) patch.flag = c.flag

        await admin
          .from('lab_results')
          .update(patch)
          .eq('id', c.id)
          .eq('report_id', reportId)
          .eq('patient_id', user.id)

        hasCorrections = true
      }
    }

    const finalStatus = hasCorrections ? 'corrected' : 'confirmed'

    // Mark remaining pending lab rows confirmed
    await admin
      .from('lab_results')
      .update({ confirmation_status: 'confirmed' })
      .eq('report_id', reportId)
      .eq('confirmation_status', 'pending_confirmation')

    await admin
      .from('reports')
      .update({
        confirmation_status: finalStatus,
        needs_review: false,
        confirmed_at: now,
        confirmed_by: user.id,
      })
      .eq('id', reportId)

    // Update last_logged_at for gentle retention scheduler
    await admin
      .from('checkin_preferences')
      .upsert(
        { user_id: user.id, last_logged_at: now, updated_at: now },
        { onConflict: 'user_id' }
      )

    // NOW safely notify connected caregivers using the verified readings only
    const { data: confirmedLabs } = await admin
      .from('lab_results')
      .select('test_name, value, unit, flag')
      .eq('report_id', reportId)

    const abnormal = (confirmedLabs || []).filter(
      (l: { flag?: string | null }) => l.flag && l.flag !== 'normal'
    )

    let alertsSent = 0
    if (abnormal.length > 0) {
      const { data: links } = await admin
        .from('family_members')
        .select('owner_id, member_id')
        .eq('status', 'accepted')
        .or(`owner_id.eq.${user.id},member_id.eq.${user.id}`)

      if (links && links.length > 0) {
        const { data: patient } = await admin
          .from('users')
          .select('first_name, email')
          .eq('id', user.id)
          .maybeSingle()

        const who = patient?.first_name || patient?.email || 'Patient'
        const isCritical = abnormal.some(
          (l: { flag?: string | null }) => l.flag?.toLowerCase() === 'critical'
        )
        const detailsList = abnormal
          .map(
            (l: { test_name: string; value: number | null; unit: string | null; flag: string | null }) =>
              `${l.test_name}: ${l.value ?? ''} ${l.unit ?? ''} (${(l.flag || '').toUpperCase()})`
          )
          .join(', ')

        const caregiverIds = Array.from(
          new Set<string>(
            links.map((l: { owner_id: string; member_id: string }) =>
              l.owner_id === user.id ? l.member_id : l.owner_id
            )
          )
        )

        if (caregiverIds.length > 0) {
          await admin.from('notifications').insert(
            caregiverIds.map((caregiverId) => ({
              user_id: caregiverId,
              type: isCritical ? 'critical_alert' : 'critical_ai_alert',
              title: isCritical
                ? `VERIFIED CRITICAL ALERT: ${who}`
                : `Verified Lab Update: ${who}`,
              body: `${who} confirmed ${abnormal.length} flagged reading(s) in "${report.title}": ${detailsList}.`,
            }))
          )
          alertsSent = caregiverIds.length
        }
      }
    }

    await regenerateAnalyticsForUser(user.id).catch(() => {})
    await logAudit({
      actorId: user.id,
      action: 'UPDATE',
      table: 'reports',
      recordId: reportId,
      ip: requestIp(req),
    })

    return NextResponse.json({
      ok: true,
      status: finalStatus,
      alertsSent,
    })
  } catch (err) {
    return apiError(err instanceof Error ? err.message : 'Confirmation failed', 500)
  }
}
