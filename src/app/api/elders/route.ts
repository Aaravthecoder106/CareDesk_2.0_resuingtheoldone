import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  getEldersForCaregiver,
  provisionAndLinkElderByPhone,
  resendElderConsentInvite,
  unlinkElderForCaregiver,
  updateElderSettings,
} from '@/lib/data/elders'
import { getActiveWhatsAppProvider } from '@/lib/whatsapp/meta-client'
import { apiLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { logAudit, requestIp } from '@/lib/data/audit'
import { logger } from '@/lib/logger'

const createElderSchema = z.object({
  name: z.string().min(1, 'Elder name is required').max(100),
  phoneNumber: z.string().min(8, 'Valid WhatsApp number with country code is required').max(30),
  relation: z.string().max(60).optional(),
  dailyCheckinEnabled: z.boolean().optional(),
  dailyCheckinTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24-hour time').optional(),
  timezone: z.string().max(64).optional(),
})

const patchElderSchema = z.object({
  id: z.string().min(1, 'Elder id is required'),
  action: z.enum(['resend_consent', 'update_settings']).optional(),
  name: z.string().min(1).max(100).optional(),
  relation: z.string().max(60).optional(),
  dailyCheckinEnabled: z.boolean().optional(),
  dailyCheckinTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24-hour time').optional(),
  timezone: z.string().max(64).optional(),
})

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const elders = await getEldersForCaregiver(user.id)
    return NextResponse.json({
      ok: true,
      elders,
      activeProvider: getActiveWhatsAppProvider(),
    })
  } catch (err) {
    logger.error({ route: '/api/elders:GET', err: err instanceof Error ? err.message : String(err) }, 'Failed to fetch elders')
    return apiError('Failed to fetch linked elders')
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const rateLimited = applyRateLimit(req, apiLimiter, user.id)
    if (rateLimited) return rateLimited

    const body = await req.json()
    const parsed = createElderSchema.safeParse(body)
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid input', 400)
    }

    const result = await provisionAndLinkElderByPhone({
      caregiverId: user.id,
      name: parsed.data.name,
      phoneNumber: parsed.data.phoneNumber,
      relation: parsed.data.relation,
      dailyCheckinEnabled: parsed.data.dailyCheckinEnabled,
      dailyCheckinTime: parsed.data.dailyCheckinTime,
      timezone: parsed.data.timezone,
    })

    if (!result.ok) {
      return apiError(result.error, 400)
    }

    await logAudit({
      actorId: user.id,
      action: 'INSERT',
      table: 'elders',
      recordId: result.elder.id,
      ip: requestIp(req),
    })

    return NextResponse.json({
      ok: true,
      elder: result.elder,
      consentInvite: result.consentInvite,
    })
  } catch (err) {
    logger.error({ route: '/api/elders:POST', err: err instanceof Error ? err.message : String(err) }, 'Failed to link elder')
    return apiError(err instanceof Error ? err.message : 'Failed to link elder')
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const rateLimited = applyRateLimit(req, apiLimiter, user.id)
    if (rateLimited) return rateLimited

    const body = await req.json()
    const parsed = patchElderSchema.safeParse(body)
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid input', 400)
    }

    if (parsed.data.action === 'resend_consent') {
      const resendRes = await resendElderConsentInvite(user.id, parsed.data.id)
      if (!resendRes.ok) {
        return apiError(resendRes.error, 400)
      }
      return NextResponse.json({
        ok: true,
        elder: resendRes.elder,
        consentInvite: resendRes.consentInvite,
      })
    }

    const updateRes = await updateElderSettings({
      caregiverId: user.id,
      elderRecordId: parsed.data.id,
      name: parsed.data.name,
      relation: parsed.data.relation,
      dailyCheckinEnabled: parsed.data.dailyCheckinEnabled,
      dailyCheckinTime: parsed.data.dailyCheckinTime,
      timezone: parsed.data.timezone,
    })

    if (!updateRes.ok) {
      return apiError(updateRes.error, 400)
    }

    await logAudit({
      actorId: user.id,
      action: 'UPDATE',
      table: 'elders',
      recordId: updateRes.elder.id,
      ip: requestIp(req),
    })

    return NextResponse.json({ ok: true, elder: updateRes.elder })
  } catch (err) {
    logger.error({ route: '/api/elders:PATCH', err: err instanceof Error ? err.message : String(err) }, 'Failed to update elder')
    return apiError(err instanceof Error ? err.message : 'Failed to update elder')
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return apiError('Missing elder id', 400)

    const ok = await unlinkElderForCaregiver(user.id, id)
    return NextResponse.json({ ok })
  } catch (err) {
    logger.error({ route: '/api/elders:DELETE', err: err instanceof Error ? err.message : String(err) }, 'Failed to unlink elder')
    return apiError('Failed to unlink elder')
  }
}
