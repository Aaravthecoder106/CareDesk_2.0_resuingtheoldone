import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import {
  AFFILIATE_COMMISSION_RATE,
  type BillingGateway,
  type BillingInterval,
  type PaidTierId,
  type TierId,
} from '@/lib/plans'

// Dedicated untyped handle for billing tables introduced in migration 0012
// until generated Supabase Database types are refreshed.
function billingDb() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createAdminSupabaseClient() as any
}

/**
 * Atomically claim a webhook event ID in `processed_webhooks`.
 * Returns `true` if this invocation won the lock and should process the event,
 * or `false` if this event ID was already processed (safe idempotent retry).
 */
export async function claimWebhookEvent(params: {
  eventId: string
  gateway: BillingGateway
  eventType: string
}): Promise<boolean> {
  const db = billingDb()
  const { error } = await db
    .from('processed_webhooks')
    .insert({
      event_id: params.eventId,
      gateway: params.gateway,
      event_type: params.eventType,
    })

  if (!error) return true
  // Postgres unique_violation (23505) means another delivery already claimed it.
  if (error.code === '23505') return false
  throw new Error(`Failed to claim webhook event: ${error.message}`)
}

export async function activatePaidSubscription(params: {
  userId: string
  gateway: BillingGateway
  planTier: PaidTierId
  interval: BillingInterval
  currency: 'USD' | 'INR'
  externalSubscriptionId?: string | null
  externalOrderId?: string | null
  externalPaymentId?: string | null
  periodEnd?: Date | null
  customerId?: string | null
}) {
  const db = billingDb()
  const now = new Date()
  const computedPeriodEnd = params.periodEnd ?? new Date(now)
  if (!params.periodEnd) {
    if (params.interval === 'monthly') {
      computedPeriodEnd.setUTCMonth(computedPeriodEnd.getUTCMonth() + 1)
    } else {
      computedPeriodEnd.setUTCFullYear(computedPeriodEnd.getUTCFullYear() + 1)
    }
  }

  const { error: subErr } = await db.from('subscriptions').upsert(
    {
      user_id: params.userId,
      gateway: params.gateway,
      plan_tier: params.planTier,
      interval: params.interval,
      currency: params.currency,
      status: 'active',
      external_subscription_id: params.externalSubscriptionId ?? null,
      external_order_id: params.externalOrderId ?? null,
      external_payment_id: params.externalPaymentId ?? null,
      current_period_start: now.toISOString(),
      current_period_end: computedPeriodEnd.toISOString(),
      cancel_at_period_end: false,
      updated_at: now.toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (subErr) throw subErr

  const userPatch: Record<string, string> = {
    plan_tier: params.planTier,
    updated_at: now.toISOString(),
  }
  if (params.customerId) {
    if (params.gateway === 'dodo_payments') userPatch.dodo_customer_id = params.customerId
    if (params.gateway === 'razorpay') userPatch.razorpay_customer_id = params.customerId
  }

  const { error: userErr } = await db.from('users').update(userPatch).eq('id', params.userId)
  if (userErr) throw userErr
}

export async function updateSubscriptionStatus(params: {
  userId?: string | null
  externalSubscriptionId?: string | null
  status: 'active' | 'past_due' | 'canceled' | 'halted' | 'on_hold'
  downgradeToFree?: boolean
}) {
  const db = billingDb()
  let userId = params.userId ?? null

  if (!userId && params.externalSubscriptionId) {
    const { data } = await db
      .from('subscriptions')
      .select('user_id')
      .eq('external_subscription_id', params.externalSubscriptionId)
      .maybeSingle()
    userId = data?.user_id ?? null
  }
  if (!userId) return

  const nextTier: TierId | undefined = params.downgradeToFree ? 'free' : undefined
  const patch: Record<string, unknown> = {
    status: params.status,
    cancel_at_period_end: params.status === 'canceled',
    updated_at: new Date().toISOString(),
  }
  if (nextTier) patch.plan_tier = nextTier

  await db.from('subscriptions').update(patch).eq('user_id', userId)

  if (nextTier) {
    await db
      .from('users')
      .update({ plan_tier: nextTier, updated_at: new Date().toISOString() })
      .eq('id', userId)
  }
}

/**
 * Credits 25% creator commission in `affiliate_ledger` when the paying user
 * was referred via `?ref=<slug>`. `event_id` UNIQUE prevents double-crediting.
 */
export async function creditAffiliateIfReferred(params: {
  userId: string
  gateway: BillingGateway
  eventId: string
  grossAmount: number
  currency: 'USD' | 'INR'
}) {
  if (!params.grossAmount || params.grossAmount <= 0) return

  const db = billingDb()
  const { data: user } = await db
    .from('users')
    .select('referred_by')
    .eq('id', params.userId)
    .maybeSingle()

  const creatorSlug = user?.referred_by as string | null | undefined
  if (!creatorSlug) return

  const commission = Math.round(params.grossAmount * AFFILIATE_COMMISSION_RATE * 100) / 100

  const { error } = await db.from('affiliate_ledger').insert({
    creator_slug: creatorSlug,
    referred_user_id: params.userId,
    gateway: params.gateway,
    event_id: params.eventId,
    gross_amount: params.grossAmount,
    commission_amount: commission,
    currency: params.currency,
    status: 'pending',
  })

  if (error && error.code !== '23505') {
    throw new Error(`Failed to record affiliate commission: ${error.message}`)
  }
}

/** Save initial `?ref=` slug on user row once (never overwrites an existing referrer). */
export async function assignReferrerIfUnset(userId: string, refSlug: string) {
  const db = billingDb()
  await db
    .from('users')
    .update({ referred_by: refSlug })
    .eq('id', userId)
    .is('referred_by', null)
}
