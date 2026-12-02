import 'server-only'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import type { Tables } from '@/lib/supabase/types'
import { normalizePhoneNumber, getPhoneLookupVariants } from '@/lib/whatsapp/utils'

export { normalizePhoneNumber, getPhoneLookupVariants }
export type ElderRecord = Tables<'elders'>

export async function getElderByPhone(rawPhone: string): Promise<ElderRecord | null> {
  const admin = createAdminSupabaseClient()
  const variants = getPhoneLookupVariants(rawPhone)
  if (variants.length === 0) return null

  try {
    const { data: elder, error } = await admin
      .from('elders')
      .select('*')
      .in('phone_number', variants)
      .limit(1)
      .maybeSingle()

    if (!error && elder) return elder
    if (error && error.code !== 'PGRST116') {
      logger.warn({ route: 'getElderByPhone', err: error.message, phone: rawPhone }, 'Query error on elders table')
    }

    const cleanDigits = normalizePhoneNumber(rawPhone)
    const { data: authData } = await admin.auth.admin.listUsers({ perPage: 100 })
    if (authData?.users) {
      for (const u of authData.users) {
        const userPhone = u.phone || (u.user_metadata?.phone as string | undefined) || ''
        const cleanUserPhone = normalizePhoneNumber(userPhone)
        if (cleanUserPhone && (cleanUserPhone === cleanDigits || variants.includes(cleanUserPhone))) {
          const { data: link } = await admin
            .from('family_members')
            .select('owner_id, member_id')
            .eq('status', 'accepted')
            .or(`owner_id.eq.${u.id},member_id.eq.${u.id}`)
            .maybeSingle()

          if (link) {
            const caregiverId = link.owner_id === u.id ? link.member_id : link.owner_id
            const elderName =
              u.user_metadata?.full_name ||
              [u.user_metadata?.first_name, u.user_metadata?.last_name].filter(Boolean).join(' ') ||
              'Family Elder'

            const { data: newElder } = await admin
              .from('elders')
              .upsert(
                { elder_id: u.id, caregiver_id: caregiverId, name: elderName, phone_number: cleanDigits },
                { onConflict: 'phone_number' }
              )
              .select('*')
              .maybeSingle()

            if (newElder) return newElder
            return {
              id: u.id,
              elder_id: u.id,
              caregiver_id: caregiverId,
              name: elderName,
              phone_number: cleanDigits,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }
          }
        }
      }
    }
    return null
  } catch (err) {
    logger.error({ route: 'getElderByPhone', err: err instanceof Error ? err.message : String(err) }, 'Failed to lookup elder by phone')
    return null
  }
}

export async function linkElderPhoneNumber(params: {
  elderId: string
  caregiverId: string
  name: string
  phoneNumber: string
}): Promise<{ ok: true; elder: ElderRecord } | { ok: false; error: string }> {
  try {
    const admin = createAdminSupabaseClient()
    const cleanPhone = normalizePhoneNumber(params.phoneNumber)
    if (!cleanPhone) return { ok: false, error: 'Invalid phone number' }

    const { data, error } = await admin
      .from('elders')
      .upsert(
        {
          elder_id: params.elderId,
          caregiver_id: params.caregiverId,
          name: params.name.trim(),
          phone_number: cleanPhone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'phone_number' }
      )
      .select('*')
      .single()

    if (error || !data) return { ok: false, error: error?.message || 'Failed to link elder phone' }
    return { ok: true, elder: data }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function getEldersForCaregiver(caregiverId: string): Promise<ElderRecord[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('elders')
    .select('*')
    .eq('caregiver_id', caregiverId)
    .order('created_at', { ascending: false })

  if (error) {
    logger.warn({ route: 'getEldersForCaregiver', err: error.message }, 'Failed to list elders')
    return []
  }
  return data || []
}
