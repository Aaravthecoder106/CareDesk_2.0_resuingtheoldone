import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  getEldersForCaregiver,
  provisionAndLinkElderByPhone,
  unlinkElderForCaregiver,
} from '@/lib/data/elders'
import { apiLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { logAudit, requestIp } from '@/lib/data/audit'
import { logger } from '@/lib/logger'

const createElderSchema = z.object({
  name: z.string().min(1, 'Elder name is required').max(100),
  phoneNumber: z.string().min(8, 'Valid WhatsApp number with country code is required').max(30),
  relation: z.string().max(60).optional(),
})

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const elders = await getEldersForCaregiver(user.id)
    return NextResponse.json({ ok: true, elders })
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

    return NextResponse.json({ ok: true, elder: result.elder })
  } catch (err) {
    logger.error({ route: '/api/elders:POST', err: err instanceof Error ? err.message : String(err) }, 'Failed to link elder')
    return apiError(err instanceof Error ? err.message : 'Failed to link elder')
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
