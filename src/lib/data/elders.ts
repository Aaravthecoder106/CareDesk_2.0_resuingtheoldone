import 'server-only'
import crypto from 'crypto'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import type { Tables, TablesUpdate } from '@/lib/supabase/types'
import { normalizePhoneNumber, getPhoneLookupVariants } from '@/lib/whatsapp/utils'
import {
  buildConsentInviteMessage,
  sendWhatsAppConsentInvite,
  type WhatsAppProvider,
} from '@/lib/whatsapp/meta-client'

export { normalizePhoneNumber, getPhoneLookupVariants }
export type ElderRecord = Tables<'elders'>
export type WhatsAppActivityLogRecord = Tables<'whatsapp_activity_logs'>

export interface ConsentInviteOutcome {
  ok: boolean
  provider?: WhatsAppProvider
  messageId?: string
  error?: string
  errorCode?: string
}

async function getCaregiverDisplayName(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  caregiverId: string
): Promise<string> {
  const { data: caregiverUser } = await admin
    .from('users')
    .select('first_name, last_name, email')
    .eq('id', caregiverId)
    .maybeSingle()

  return (
    [caregiverUser?.first_name, caregiverUser?.last_name].filter(Boolean).join(' ') ||
    caregiverUser?.email ||
    'Your family caregiver'
  )
}

export async function recordWhatsAppActivity(params: {
  elderRecordId?: string | null
  elderId?: string | null
  caregiverId: string
  direction: 'outbound' | 'inbound'
  kind: 'consent_invite' | 'consent_reply' | 'daily_checkin' | 'report_ingest' | 'caregiver_note' | 'ai_reply'
  body: string
  provider?: string | null
  providerMessageId?: string | null
  status?: string
  errorMessage?: string | null
}): Promise<void> {
  try {
    const admin = createAdminSupabaseClient()
    await admin.from('whatsapp_activity_logs').insert({
      elder_record_id: params.elderRecordId ?? null,
      elder_id: params.elderId ?? null,
      caregiver_id: params.caregiverId,
      direction: params.direction,
      kind: params.kind,
      body: params.body,
      provider: params.provider ?? null,
      provider_message_id: params.providerMessageId ?? null,
      status: params.status ?? 'sent',
      error_message: params.errorMessage ?? null,
    })
  } catch (err) {
    logger.warn(
      { route: 'recordWhatsAppActivity', err: err instanceof Error ? err.message : String(err) },
      'Non-fatal error writing whatsapp_activity_logs'
    )
  }
}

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
            .select('owner_id, member_id, relation')
            .eq('status', 'accepted')
            .or(`owner_id.eq.${u.id},member_id.eq.${u.id}`)
            .maybeSingle()

          if (link) {
            const caregiverId = link.owner_id === u.id ? link.member_id : link.owner_id
            const elderName =
              u.user_metadata?.full_name ||
              [u.user_metadata?.first_name, u.user_metadata?.last_name].filter(Boolean).join(' ') ||
              'Family Elder'

            const nowIso = new Date().toISOString()
            const { data: newElder } = await admin
              .from('elders')
              .upsert(
                {
                  elder_id: u.id,
                  caregiver_id: caregiverId,
                  name: elderName,
                  phone_number: cleanDigits,
                  relationship: link.relation || 'Elder / Parent',
                  consent_status: 'accepted',
                  consent_responded_at: nowIso,
                },
                { onConflict: 'phone_number' }
              )
              .select('*')
              .maybeSingle()

            if (newElder) return newElder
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
  dailyCheckinEnabled?: boolean
  dailyCheckinTime?: string
  timezone?: string
}): Promise<
  | { ok: true; elder: ElderRecord; consentInvite: ConsentInviteOutcome }
  | { ok: false; error: string }
> {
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
    const dailyCheckinEnabled = params.dailyCheckinEnabled ?? true
    const dailyCheckinTime = params.dailyCheckinTime || '09:00'
    const timezone = params.timezone || 'Asia/Kolkata'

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

    const alreadyAccepted = existingElder?.consent_status === 'accepted'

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
      {
        owner_id: params.caregiverId,
        member_id: elderId,
        relation,
        status: alreadyAccepted ? 'accepted' : 'pending',
      },
      { onConflict: 'owner_id,member_id' }
    )
    if (familyErr) return { ok: false, error: `Failed to link Care Circle: ${familyErr.message}` }

    const nowIso = new Date().toISOString()
    const { data: elderRow, error: elderErr } = await admin
      .from('elders')
      .upsert(
        {
          elder_id: elderId,
          caregiver_id: params.caregiverId,
          name: trimmedName,
          phone_number: cleanPhone,
          relationship: relation,
          consent_status: alreadyAccepted ? 'accepted' : 'pending',
          consent_requested_at: alreadyAccepted ? existingElder?.consent_requested_at || nowIso : nowIso,
          consent_error: null,
          daily_checkin_enabled: dailyCheckinEnabled,
          daily_checkin_time: dailyCheckinTime,
          timezone,
          updated_at: nowIso,
        },
        { onConflict: 'phone_number' }
      )
      .select('*')
      .single()

    if (elderErr || !elderRow) {
      return { ok: false, error: elderErr?.message || 'Failed to save elder phone mapping' }
    }

    const caregiverName = await getCaregiverDisplayName(admin, params.caregiverId)

    let consentInvite: ConsentInviteOutcome = { ok: true }
    if (!alreadyAccepted) {
      const inviteRes = await sendWhatsAppConsentInvite({
        recipientPhone: cleanPhone,
        elderName: trimmedName,
        caregiverName,
        relation,
      }).catch((err) => ({
        ok: false,
        provider: 'none' as const,
        messageId: undefined as string | undefined,
        errorCode: undefined as string | undefined,
        error: err instanceof Error ? err.message : String(err),
        body: buildConsentInviteMessage({ elderName: trimmedName, caregiverName, relation }),
      }))

      consentInvite = {
        ok: inviteRes.ok,
        provider: inviteRes.provider,
        messageId: inviteRes.messageId,
        error: inviteRes.error,
        errorCode: inviteRes.errorCode,
      }

      const inviteErrorMsg = inviteRes.ok
        ? null
        : inviteRes.errorCode
          ? `[${inviteRes.errorCode}] ${inviteRes.error || 'Failed to deliver WhatsApp confirmation prompt'}`
          : inviteRes.error || 'Failed to deliver WhatsApp confirmation prompt'

      const { data: refreshedElder } = await admin
        .from('elders')
        .update({ consent_error: inviteErrorMsg, updated_at: new Date().toISOString() })
        .eq('id', elderRow.id)
        .select('*')
        .maybeSingle()

      if (refreshedElder) {
        Object.assign(elderRow, refreshedElder)
      }

      await recordWhatsAppActivity({
        elderRecordId: elderRow.id,
        elderId,
        caregiverId: params.caregiverId,
        direction: 'outbound',
        kind: 'consent_invite',
        body: inviteRes.body,
        provider: inviteRes.provider || null,
        providerMessageId: inviteRes.messageId || null,
        status: inviteRes.ok ? 'sent' : 'failed',
        errorMessage: inviteErrorMsg,
      })

      await admin.from('notifications').insert({
        user_id: params.caregiverId,
        type: 'family_invite',
        title: inviteRes.ok ? 'WhatsApp Consent Prompt Sent' : 'WhatsApp Elder Added (Confirmation Pending)',
        body: inviteRes.ok
          ? `Sent a WhatsApp confirmation request to ${trimmedName} (+${cleanPhone}). They just need to reply YES on WhatsApp to activate reporting and daily AI check-ins.`
          : `${trimmedName} (+${cleanPhone}) was added as pending, but WhatsApp invite delivery returned: ${inviteErrorMsg}`,
      })
    }

    return { ok: true, elder: elderRow, consentInvite }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function resendElderConsentInvite(
  caregiverId: string,
  elderRecordId: string
): Promise<
  | { ok: true; elder: ElderRecord; consentInvite: ConsentInviteOutcome }
  | { ok: false; error: string }
> {
  try {
    const admin = createAdminSupabaseClient()
    const { data: elder, error } = await admin
      .from('elders')
      .select('*')
      .eq('id', elderRecordId)
      .eq('caregiver_id', caregiverId)
      .maybeSingle()

    if (error || !elder) {
      return { ok: false, error: 'Elder record not found' }
    }

    const caregiverName = await getCaregiverDisplayName(admin, caregiverId)
    const inviteRes = await sendWhatsAppConsentInvite({
      recipientPhone: elder.phone_number,
      elderName: elder.name,
      caregiverName,
      relation: elder.relationship || 'Family Caregiver',
    })

    const inviteErrorMsg = inviteRes.ok
      ? null
      : inviteRes.errorCode
        ? `[${inviteRes.errorCode}] ${inviteRes.error || 'Failed to deliver WhatsApp invite'}`
        : inviteRes.error || 'Failed to deliver WhatsApp invite'

    const nowIso = new Date().toISOString()
    const { data: updatedElder } = await admin
      .from('elders')
      .update({
        consent_status: elder.consent_status === 'accepted' ? 'accepted' : 'pending',
        consent_requested_at: nowIso,
        consent_error: inviteErrorMsg,
        updated_at: nowIso,
      })
      .eq('id', elder.id)
      .select('*')
      .single()

    await recordWhatsAppActivity({
      elderRecordId: elder.id,
      elderId: elder.elder_id,
      caregiverId,
      direction: 'outbound',
      kind: 'consent_invite',
      body: inviteRes.body,
      provider: inviteRes.provider || null,
      providerMessageId: inviteRes.messageId || null,
      status: inviteRes.ok ? 'sent' : 'failed',
      errorMessage: inviteErrorMsg,
    })

    return {
      ok: true,
      elder: updatedElder || elder,
      consentInvite: {
        ok: inviteRes.ok,
        provider: inviteRes.provider,
        messageId: inviteRes.messageId,
        error: inviteRes.error,
        errorCode: inviteRes.errorCode,
      },
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function updateElderSettings(params: {
  caregiverId: string
  elderRecordId: string
  name?: string
  relation?: string
  dailyCheckinEnabled?: boolean
  dailyCheckinTime?: string
  timezone?: string
}): Promise<{ ok: true; elder: ElderRecord } | { ok: false; error: string }> {
  try {
    const admin = createAdminSupabaseClient()
    const patch: TablesUpdate<'elders'> = { updated_at: new Date().toISOString() }
    if (params.name !== undefined) patch.name = params.name.trim()
    if (params.relation !== undefined) patch.relationship = params.relation.trim()
    if (params.dailyCheckinEnabled !== undefined) patch.daily_checkin_enabled = params.dailyCheckinEnabled
    if (params.dailyCheckinTime !== undefined) patch.daily_checkin_time = params.dailyCheckinTime
    if (params.timezone !== undefined) patch.timezone = params.timezone

    const { data, error } = await admin
      .from('elders')
      .update(patch)
      .eq('id', params.elderRecordId)
      .eq('caregiver_id', params.caregiverId)
      .select('*')
      .single()

    if (error || !data) {
      return { ok: false, error: error?.message || 'Failed to update elder settings' }
    }

    if (params.relation !== undefined) {
      await admin
        .from('family_members')
        .update({ relation: params.relation.trim() })
        .eq('owner_id', params.caregiverId)
        .eq('member_id', data.elder_id)
    }

    return { ok: true, elder: data }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function handleElderConsentResponse(params: {
  elder: ElderRecord
  accepted: boolean
  rawReply: string
  replyMessage: string
}): Promise<void> {
  const admin = createAdminSupabaseClient()
  const nowIso = new Date().toISOString()
  const nextStatus = params.accepted ? 'accepted' : 'declined'

  await admin
    .from('elders')
    .update({
      consent_status: nextStatus,
      consent_responded_at: nowIso,
      consent_error: null,
      last_inbound_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', params.elder.id)

  await admin
    .from('family_members')
    .update({ status: nextStatus })
    .eq('owner_id', params.elder.caregiver_id)
    .eq('member_id', params.elder.elder_id)

  await admin.from('notifications').insert({
    user_id: params.elder.caregiver_id,
    type: params.accepted ? 'family_confirmed' : 'health_alert',
    title: params.accepted
      ? `${params.elder.name} Connected on WhatsApp`
      : `${params.elder.name} Declined WhatsApp Connection`,
    body: params.accepted
      ? `${params.elder.name} replied YES on WhatsApp! Lab reports, voice notes, and daily AI check-ins are now active.`
      : `${params.elder.name} replied NO to the CareDesk WhatsApp invitation. You can resend an invitation anytime.`,
  })

  await recordWhatsAppActivity({
    elderRecordId: params.elder.id,
    elderId: params.elder.elder_id,
    caregiverId: params.elder.caregiver_id,
    direction: 'inbound',
    kind: 'consent_reply',
    body: params.rawReply,
    status: 'received',
  })

  await recordWhatsAppActivity({
    elderRecordId: params.elder.id,
    elderId: params.elder.elder_id,
    caregiverId: params.elder.caregiver_id,
    direction: 'outbound',
    kind: 'ai_reply',
    body: params.replyMessage,
    status: 'sent',
  })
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

export async function getWhatsAppActivityForCaregiver(
  caregiverId: string,
  elderId?: string
): Promise<WhatsAppActivityLogRecord[]> {
  const admin = createAdminSupabaseClient()
  let query = admin
    .from('whatsapp_activity_logs')
    .select('*')
    .eq('caregiver_id', caregiverId)
    .order('created_at', { ascending: false })
    .limit(80)

  if (elderId) {
    query = query.eq('elder_id', elderId)
  }

  const { data, error } = await query
  if (error) {
    logger.warn({ route: 'getWhatsAppActivityForCaregiver', err: error.message }, 'Failed to query whatsapp_activity_logs')
    return []
  }
  return data || []
}

export async function unlinkElderForCaregiver(caregiverId: string, elderRecordId: string): Promise<boolean> {
  const admin = createAdminSupabaseClient()
  const { data: elder } = await admin
    .from('elders')
    .select('elder_id')
    .eq('id', elderRecordId)
    .eq('caregiver_id', caregiverId)
    .maybeSingle()

  const { error } = await admin
    .from('elders')
    .delete()
    .eq('id', elderRecordId)
    .eq('caregiver_id', caregiverId)

  if (!error && elder?.elder_id) {
    await admin
      .from('family_members')
      .delete()
      .eq('owner_id', caregiverId)
      .eq('member_id', elder.elder_id)
  }
  return !error
    }
