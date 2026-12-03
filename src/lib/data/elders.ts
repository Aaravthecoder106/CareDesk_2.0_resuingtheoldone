import 'server-only'
import crypto from 'crypto'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import type { Tables } from '@/lib/supabase/types'
import { normalizePhoneNumber, getPhoneLookupVariants } from '@/lib/whatsapp/utils'
import { sendWhatsAppWelcomeGreeting } from '@/lib/whatsapp/meta-client'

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

export async function provisionAndLinkElderByPhone(params: {
  caregiverId: string
  name: string
  phoneNumber: string
  relation?: string
}): Promise<{ ok: true; elder: ElderRecord; greeting?: { textOk: boolean; templateOk: boolean } } | { ok: false; error: string }> {
  try {
    const admin = createAdminSupabaseClient()
    const cleanPhone = normalizePhoneNumber(params.phoneNumber)
    if (cleanPhone.length < 8) {
      return { ok: false, error: 'Enter a valid WhatsApp phone number including country code (e.g. 919876543210).' }
    }

    const trimmedName = params.name.trim()
    const nameParts = trimmedName.split(/\s+/)
    const firstName = nameParts[0] || trimmedName
    const lastName = nameParts.slice(1).join(' ') || ''
    const relation = params.relation?.trim() || 'Elder / Parent'

    const variants = getPhoneLookupVariants(params.phoneNumber)
    const { data: existingElder } = await admin
      .from('elders')
      .select('*')
      .in('phone_number', variants)
      .limit(1)
      .maybeSingle()

    if (existingElder && existingElder.caregiver_id !== params.caregiverId) {
      return { ok: false, error: 'This WhatsApp phone number is already linked to another caregiver.' }
    }

    let elderId = existingElder?.elder_id
    const internalEmail = `whatsapp_${cleanPhone}@elder.caredesk.internal`

    if (!elderId) {
      const { data: existingUser } = await admin
        .from('users')
        .select('id')
        .eq('email', internalEmail)
        .maybeSingle()
      elderId = existingUser?.id
    }

    if (!elderId) {
      const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
        email: internalEmail,
        password: crypto.randomBytes(24).toString('hex'),
        email_confirm: true,
        user_metadata: {
          first_name: firstName,
          last_name: lastName,
          full_name: trimmedName,
          role: 'patient',
          elder_care_role: 'patient',
          phone: cleanPhone,
          whatsapp_only: true,
        },
      })
      if (authErr || !createdAuth?.user) {
        return { ok: false, error: authErr?.message || 'Failed to provision elder profile' }
      }
      elderId = createdAuth.user.id
    }

    await admin.from('users').upsert(
      { id: elderId, email: internalEmail, first_name: firstName, last_name: lastName, role: 'patient' },
      { onConflict: 'id' }
    )
    await admin.from('patients').upsert({ id: elderId }, { onConflict: 'id', ignoreDuplicates: true })

    const { error: familyErr } = await admin.from('family_members').upsert(
      { owner_id: params.caregiverId, member_id: elderId, relation, status: 'accepted' },
      { onConflict: 'owner_id,member_id' }
    )
    if (familyErr) return { ok: false, error: `Failed to link Care Circle: ${familyErr.message}` }

    const { data: elderRow, error: elderErr } = await admin
      .from('elders')
      .upsert(
        {
          elder_id: elderId,
          caregiver_id: params.caregiverId,
          name: trimmedName,
          phone_number: cleanPhone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'phone_number' }
      )
      .select('*')
      .single()

    if (elderErr || !elderRow) {
      return { ok: false, error: elderErr?.message || 'Failed to save elder phone mapping' }
    }

    const { data: caregiverUser } = await admin
      .from('users')
      .select('first_name, last_name, email')
      .eq('id', params.caregiverId)
      .maybeSingle()

    const caregiverName =
      [caregiverUser?.first_name, caregiverUser?.last_name].filter(Boolean).join(' ') ||
      caregiverUser?.email ||
      'Your family caregiver'

    const greeting = await sendWhatsAppWelcomeGreeting({
      recipientPhone: cleanPhone,
      elderName: trimmedName,
      caregiverName,
    }).catch(() => ({ textOk: false, templateOk: false }))

    await admin.from('notifications').insert({
      user_id: params.caregiverId,
      type: 'family_confirmed',
      title: 'WhatsApp Elder Linked',
      body: `${trimmedName} (+${cleanPhone}) is now connected. Any lab reports, prescriptions, voice notes, or questions they send on WhatsApp will appear automatically in your dashboard.`,
    })

    return { ok: true, elder: elderRow, greeting }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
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

export async function unlinkElderForCaregiver(caregiverId: string, elderRecordId: string): Promise<boolean> {
  const admin = createAdminSupabaseClient()
  const { error } = await admin
    .from('elders')
    .delete()
    .eq('id', elderRecordId)
    .eq('caregiver_id', caregiverId)
  return !error
}
