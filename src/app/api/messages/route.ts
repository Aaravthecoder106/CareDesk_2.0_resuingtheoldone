import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  getCriticalAttentionAlerts,
  getDirectCareMessages,
  sendDirectCareMessage,
} from '@/lib/data/messages'
import { getFamilyMembers } from '@/lib/data/family'
import { apiLimiter, messageLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { logger } from '@/lib/logger'

const sendMessageSchema = z.object({
  recipientId: z.string().min(1, 'Recipient is required').max(128),
  content: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message is too long (max 2000 characters)'),
})

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const rateLimited = applyRateLimit(req, apiLimiter, user.id)
    if (rateLimited) return rateLimited

    const [alerts, messages, connected] = await Promise.all([
      getCriticalAttentionAlerts(),
      getDirectCareMessages(),
      getFamilyMembers(),
    ])

    const acceptedPartners = connected.filter((m) => m.status === 'accepted')
    const role = (user.user_metadata?.elder_care_role || user.user_metadata?.role || 'caregiver') as 'caregiver' | 'patient'

    return NextResponse.json({
      role,
      criticalAlerts: alerts,
      directMessages: messages,
      connectedPartners: acceptedPartners,
    })
  } catch (err) {
    logger.error({
      route: '/api/messages:GET',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to load messages')
    return apiError('Failed to fetch messages')
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return apiError('Unauthorized', 401)

    const rateLimited = applyRateLimit(req, messageLimiter, user.id)
    if (rateLimited) return rateLimited

    const body = await req.json()
    const parsed = sendMessageSchema.safeParse(body)
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid message', 400)
    }

    const result = await sendDirectCareMessage(parsed.data.recipientId, parsed.data.content)
    if (!result.ok) {
      return apiError(result.error, 400)
    }

    return NextResponse.json({ ok: true, message: result.message })
  } catch (err) {
    logger.error({
      route: '/api/messages:POST',
      err: err instanceof Error ? err.message : String(err),
    }, 'Failed to send message')
    return apiError('Failed to send message')
  }
}
