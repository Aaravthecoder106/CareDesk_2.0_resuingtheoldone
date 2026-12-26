import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { apiError } from '@/lib/api-helpers'

const prefsSchema = z.object({
  enabled: z.boolean().optional(),
  cadence: z.enum(['daily', 'three_per_week', 'weekly']).optional(),
  preferredHour: z.number().int().min(7).max(21).optional(),
  preferredMinute: z.union([z.literal(0), z.literal(30)]).optional(),
  pauseDays: z.number().int().min(0).max(30).optional(),
  channel: z.enum(['email', 'in_app', 'whatsapp']).optional(),
  timezone: z.string().min(2).max(64).optional(),
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function dbAdmin(): any {
  return createAdminSupabaseClient()
}

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const admin = dbAdmin()
    const [{ data: prefs }, { data: userRow }] = await Promise.all([
      admin.from('checkin_preferences').select('*').eq('user_id', user.id).maybeSingle(),
      admin.from('users').select('caregiver_timezone').eq('id', user.id).maybeSingle(),
    ])

    return NextResponse.json({
      enabled: prefs?.enabled ?? true,
      cadence: prefs?.cadence ?? 'daily',
      preferredHour: prefs?.preferred_hour ?? 8,
      preferredMinute: prefs?.preferred_minute ?? 30,
      quietStartHour: prefs?.quiet_start_hour ?? 21,
      quietEndHour: prefs?.quiet_end_hour ?? 8,
      pausedUntil: prefs?.paused_until ?? null,
      lastLoggedAt: prefs?.last_logged_at ?? null,
      channel: prefs?.channel ?? 'email',
      timezone: userRow?.caregiver_timezone ?? 'Asia/Kolkata',
    })
  } catch (err) {
    return apiError(err instanceof Error ? err.message : 'Failed to load check-in preferences', 500)
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const parsed = prefsSchema.safeParse(await req.json())
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid check-in settings', 400)
    }

    const admin = dbAdmin()
    const data = parsed.data
    const patch: Record<string, unknown> = {
      user_id: user.id,
      updated_at: new Date().toISOString(),
    }

    if (data.enabled !== undefined) patch.enabled = data.enabled
    if (data.cadence !== undefined) patch.cadence = data.cadence
    if (data.preferredHour !== undefined) patch.preferred_hour = data.preferredHour
    if (data.preferredMinute !== undefined) patch.preferred_minute = data.preferredMinute
    if (data.channel !== undefined) patch.channel = data.channel
    if (data.pauseDays !== undefined) {
      if (data.pauseDays === 0) {
        patch.paused_until = null
      } else {
        const until = new Date()
        until.setUTCDate(until.getUTCDate() + data.pauseDays)
        patch.paused_until = until.toISOString()
      }
    }

    const { error } = await admin
      .from('checkin_preferences')
      .upsert(patch, { onConflict: 'user_id' })
    if (error) throw error

    if (data.timezone) {
      await admin
        .from('users')
        .update({ caregiver_timezone: data.timezone })
        .eq('id', user.id)
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err instanceof Error ? err.message : 'Failed to save check-in preferences', 500)
  }
}
