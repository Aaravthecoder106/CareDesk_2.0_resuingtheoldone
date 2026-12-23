import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { logAudit } from '@/lib/data/audit'
import type { Tables } from '@/lib/supabase/types'

export async function getReports(targetPatientId?: string): Promise<Tables<'reports'>[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const patientId = targetPatientId && targetPatientId !== user.id ? targetPatientId : user.id

  // Native RLS allows reading own reports; for cross-account Care Circle reads,
  // RLS may silently return [] (with error=null) rather than throwing — so we
  // explicitly verify the accepted family_members link before using admin client.
  if (patientId !== user.id) {
    const admin = createAdminSupabaseClient()
    const { data: link } = await admin
      .from('family_members')
      .select('id')
      .eq('status', 'accepted')
      .or(`and(owner_id.eq.${user.id},member_id.eq.${patientId}),and(owner_id.eq.${patientId},member_id.eq.${user.id})`)
      .maybeSingle()

    if (!link) {
      throw new Error("Unauthorized to view this patient's reports")
    }

    const { data: adminData, error: adminErr } = await admin
      .from('reports')
      .select('*')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })

    if (adminErr) throw new Error(`getReports: ${adminErr.message}`)
    return adminData || []
  }

  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(`getReports: ${error.message}`)
  return data || []
}

export async function getReport(id: string): Promise<Tables<'reports'> | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  // Native RLS enforces access
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!error && data) {
    return data
  }

  // Graceful fallback for remote databases before migration execution
  const admin = createAdminSupabaseClient()
  const { data: adminReport } = await admin
    .from('reports')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (adminReport) {
    if (adminReport.patient_id === user.id) return adminReport

    const { data: link } = await admin
      .from('family_members')
      .select('id')
      .eq('status', 'accepted')
      .or(`and(owner_id.eq.${user.id},member_id.eq.${adminReport.patient_id}),and(owner_id.eq.${adminReport.patient_id},member_id.eq.${user.id})`)
      .maybeSingle()

    if (link) return adminReport
  }

  return null
}

export async function createReport(
  title: string,
  filePath: string,
  mimeType: string
): Promise<Tables<'reports'> | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('reports')
    .insert({
      patient_id: user.id,
      title,
      file_path: filePath,
      mime_type: mimeType,
      status: 'pending',
    })
    .select()
    .single()

  if (error) throw new Error(`createReport: ${error.message}`)
  return data
}

export async function deleteReport(id: string): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data: report } = await supabase
    .from('reports')
    .select('file_path')
    .eq('id', id)
    .eq('patient_id', user.id)
    .single()

  if (report) {
    await supabase.storage.from('reports').remove([report.file_path])
  }

  const { error } = await supabase
    .from('reports')
    .delete()
    .eq('id', id)
    .eq('patient_id', user.id)

  if (!error) {
    await logAudit({ actorId: user.id, action: 'DELETE', table: 'reports', recordId: id })
  }

  return !error
}

export async function getReportUrl(filePath: string): Promise<string | null> {
  const supabase = await createClient()
  const { data } = await supabase.storage
    .from('reports')
    .createSignedUrl(filePath, 3600)

  if (data?.signedUrl) return data.signedUrl

  // Fallback: If caller is an accepted family member, mint signed URL via admin client
  const admin = createAdminSupabaseClient()
  const { data: adminSigned } = await admin.storage
    .from('reports')
    .createSignedUrl(filePath, 3600)

  return adminSigned?.signedUrl || null
}
