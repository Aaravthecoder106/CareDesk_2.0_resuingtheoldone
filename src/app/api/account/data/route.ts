import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { apiError } from '@/lib/api-helpers'
import { logAudit, requestIp } from '@/lib/data/audit'

const deleteSchema = z.object({
  confirm: z.literal('DELETE'),
  deleteAccount: z.boolean().optional().default(false),
})

/**
 * DELETE /api/account/data
 * DPDP 2023 1-click "Delete All My Health Data" endpoint.
 * Permanently removes private storage objects, lab readings, reports,
 * medications, conditions, chats, alerts, and analytics snapshots.
 */
export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const parsed = deleteSchema.safeParse(await req.json())
    if (!parsed.success) {
      return apiError('Please type DELETE to confirm permanent data removal.', 400)
    }

    const userId = user.id
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createAdminSupabaseClient() as any

    // 1. Delete all files inside the user's private storage folder
    const { data: files } = await admin.storage.from('reports').list(userId, { limit: 1000 })
    if (files && files.length > 0) {
      const paths = files.map((f: { name: string }) => `${userId}/${f.name}`)
      await admin.storage.from('reports').remove(paths)
    }

    // 2. Delete all user health & activity records
    await Promise.all([
      admin.from('lab_results').delete().eq('patient_id', userId),
      admin.from('medications').delete().eq('patient_id', userId),
      admin.from('conditions').delete().eq('patient_id', userId),
      admin.from('chat_messages').delete().eq('patient_id', userId),
      admin.from('analytics_snapshots').delete().eq('patient_id', userId),
      admin.from('notifications').delete().eq('user_id', userId),
      admin.from('library_settings').delete().eq('user_id', userId),
      admin.from('checkin_preferences').delete().eq('user_id', userId),
      admin.from('reports').delete().eq('patient_id', userId),
    ])

    await logAudit({
      actorId: userId,
      action: 'DELETE',
      table: 'account_health_data',
      recordId: userId,
      ip: requestIp(req),
    })

    // 3. Optionally delete full account & auth login
    if (parsed.data.deleteAccount) {
      await admin.from('family_members').delete().or(`owner_id.eq.${userId},member_id.eq.${userId}`)
      await admin.from('family_invites').delete().eq('inviter_id', userId)
      await admin.from('usage_counters').delete().eq('user_id', userId)
      await admin.from('patients').delete().eq('user_id', userId)
      await admin.from('users').delete().eq('id', userId)
      await admin.auth.admin.deleteUser(userId)
    }

    return NextResponse.json({
      ok: true,
      deletedHealthData: true,
      deletedAccount: parsed.data.deleteAccount,
    })
  } catch (err) {
    return apiError(err instanceof Error ? err.message : 'Failed to delete data', 500)
  }
}
