import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  getCurrentMonthPeriodKey,
  getPlanConfig,
  isBillingEnabled,
  type BillingInterval,
  type PaidTierId,
  type TierId,
} from '@/lib/plans'
import { activatePaidSubscription } from '@/lib/billing/webhooks'
import type { PlanTier } from '@/lib/razorpay'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function billingDb(): any {
  return createAdminSupabaseClient()
}

function toLegacyPlanTier(tier: TierId, interval?: BillingInterval | null): PlanTier {
  if (tier === 'pro') return interval === 'yearly' ? 'pro_individual_annual' : 'pro_individual_monthly'
  if (tier === 'max') return interval === 'yearly' ? 'family_annual' : 'family_monthly'
  return 'free'
}

export async function getUserTierId(userId: string): Promise<TierId> {
  if (!isBillingEnabled()) return 'max'

  const { data } = await billingDb()
    .from('subscriptions')
    .select('plan_tier, status, current_period_end')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) return 'free'
  const active =
    (data.status === 'active' || data.status === 'trialing') &&
    (!data.current_period_end || new Date(data.current_period_end).getTime() > Date.now())

  if (active && (data.plan_tier === 'pro' || data.plan_tier === 'max')) {
    return data.plan_tier
  }
  return 'free'
}

export async function getUserSubscription(userId: string): Promise<PlanTier> {
  if (!isBillingEnabled()) return 'family_annual'
  const { data } = await billingDb()
    .from('subscriptions')
    .select('plan_tier, interval, status, current_period_end')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) return 'free'
  const active =
    (data.status === 'active' || data.status === 'trialing') &&
    (!data.current_period_end || new Date(data.current_period_end).getTime() > Date.now())

  if (!active) return 'free'
  return toLegacyPlanTier(data.plan_tier as TierId, data.interval as BillingInterval | null)
}

export async function isProUser(userId: string): Promise<boolean> {
  if (!isBillingEnabled()) return true
  const tier = await getUserTierId(userId)
  return tier === 'pro' || tier === 'max'
}

export async function getUserReportLimit(userId: string): Promise<number> {
  if (!isBillingEnabled()) return Infinity
  const tier = await getUserTierId(userId)
  return getPlanConfig(tier).quotas.pdf_scans_limit
}

export async function getUserFamilyLimit(userId: string): Promise<number> {
  if (!isBillingEnabled()) return Infinity
  const tier = await getUserTierId(userId)
  const maxCaregivers = getPlanConfig(tier).quotas.max_caregivers
  return maxCaregivers === -1 ? Infinity : maxCaregivers
}

export async function getUserReportCount(userId: string): Promise<number> {
  const tier = await getUserTierId(userId)
  const supabase = await createClient()

  if (!isBillingEnabled() || getPlanConfig(tier).quotas.pdf_quota_period === 'monthly') {
    const now = new Date()
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
    const { count } = await supabase
      .from('reports')
      .select('id', { count: 'exact', head: true })
      .eq('patient_id', userId)
      .gte('created_at', monthStart)
    return count || 0
  }

  const { count } = await supabase
    .from('reports')
    .select('id', { count: 'exact', head: true })
    .eq('patient_id', userId)
  return count || 0
}

export async function getUserFamilyCount(userId: string): Promise<number> {
  const supabase = await createClient()
  const { count } = await supabase
    .from('family_members')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .eq('status', 'accepted')
  return count || 0
}

export async function getUsageCounters(userId: string, tier: TierId) {
  const q = getPlanConfig(tier).quotas
  const scanPeriodKey = q.pdf_quota_period === 'lifetime' ? 'lifetime' : getCurrentMonthPeriodKey()
  const aiPeriodKey = q.ai_quota_period === 'lifetime' ? 'lifetime' : getCurrentMonthPeriodKey()

  const keys = Array.from(new Set([scanPeriodKey, aiPeriodKey]))
  const { data } = await billingDb()
    .from('usage_counters')
    .select('period_key, scans_used, ai_questions_used')
    .eq('user_id', userId)
    .in('period_key', keys)

  const byKey = new Map<string, { scans_used: number; ai_questions_used: number }>()
  for (const row of data || []) {
    byKey.set(row.period_key, row)
  }

  return {
    scansUsed: byKey.get(scanPeriodKey)?.scans_used ?? 0,
    aiQuestionsUsed: byKey.get(aiPeriodKey)?.ai_questions_used ?? 0,
    scansLimit: q.pdf_scans_limit,
    aiQuestionsLimit: q.ai_questions_limit,
  }
}

/**
 * Atomic pre-flight quota check (no-op returning allowed=true when BILLING_ENABLED=false).
 */
export async function checkAndIncrementQuota(
  userId: string,
  kind: 'scan' | 'ai'
): Promise<{ allowed: boolean; currentCount: number; limit: number; tier: TierId }> {
  if (!isBillingEnabled()) {
    return { allowed: true, currentCount: 0, limit: -1, tier: 'max' }
  }

  const tier = await getUserTierId(userId)
  const q = getPlanConfig(tier).quotas
  const periodKey =
    kind === 'scan'
      ? q.pdf_quota_period === 'lifetime'
        ? 'lifetime'
        : getCurrentMonthPeriodKey()
      : q.ai_quota_period === 'lifetime'
        ? 'lifetime'
        : getCurrentMonthPeriodKey()
  const limit = kind === 'scan' ? q.pdf_scans_limit : q.ai_questions_limit

  const { data, error } = await billingDb().rpc('increment_usage_counter', {
    p_user_id: userId,
    p_period_key: periodKey,
    p_kind: kind,
    p_limit: limit,
  })
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return {
    allowed: !!row?.allowed,
    currentCount: Number(row?.current_count ?? 0),
    limit,
    tier,
  }
}

export async function cancelSubscription(userId: string) {
  const { error } = await billingDb()
    .from('subscriptions')
    .update({ status: 'canceled', cancel_at_period_end: true, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
  if (error) throw error
}

export type CompleteOrderResult =
  | { ok: true; plan: string; userId: string; alreadyCompleted: boolean }
  | { ok: false; error: string }

export async function completeRazorpayOrder(
  orderId: string,
  paymentId: string
): Promise<CompleteOrderResult> {
  const db = billingDb()
  const { data: order, error: orderError } = await db
    .from('razorpay_orders')
    .select('order_id, user_id, plan_tier, interval, currency, status')
    .eq('order_id', orderId)
    .maybeSingle()

  if (orderError || !order) return { ok: false, error: 'unknown order' }
  if (order.status === 'completed') {
    return {
      ok: true,
      plan: toLegacyPlanTier(order.plan_tier, order.interval),
      userId: order.user_id,
      alreadyCompleted: true,
    }
  }

  const now = new Date()
  const { data: lockedRows, error: lockError } = await db
    .from('razorpay_orders')
    .update({ status: 'completed', payment_id: paymentId, completed_at: now.toISOString() })
    .eq('order_id', orderId)
    .eq('status', 'created')
    .select('order_id')

  if (lockError) return { ok: false, error: `order lock: ${lockError.message}` }
  if (!lockedRows || lockedRows.length === 0) {
    return {
      ok: true,
      plan: toLegacyPlanTier(order.plan_tier, order.interval),
      userId: order.user_id,
      alreadyCompleted: true,
    }
  }

  await activatePaidSubscription({
    userId: order.user_id,
    gateway: 'razorpay',
    planTier: order.plan_tier as PaidTierId,
    interval: order.interval as BillingInterval,
    currency: order.currency === 'USD' ? 'USD' : 'INR',
    externalOrderId: orderId,
    externalPaymentId: paymentId,
  })

  return {
    ok: true,
    plan: toLegacyPlanTier(order.plan_tier, order.interval),
    userId: order.user_id,
    alreadyCompleted: false,
  }
}

export async function getSubscriptionDetails(userId: string) {
  const { data } = await billingDb()
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) {
    return {
      tier: 'free' as PlanTier,
      tierId: 'free' as TierId,
      gateway: null as string | null,
      status: 'active',
      currentPeriodEnd: null as string | null,
      cancelAtPeriodEnd: false,
      razorpayPaymentId: null as string | null,
    }
  }

  const isActive =
    (data.status === 'active' || data.status === 'trialing') &&
    (data.plan_tier === 'pro' || data.plan_tier === 'max')

  const tierId: TierId = isActive ? data.plan_tier : 'free'

  return {
    tier: toLegacyPlanTier(tierId, data.interval),
    tierId,
    gateway: data.gateway ?? null,
    status: data.status,
    currentPeriodEnd: data.current_period_end ?? null,
    cancelAtPeriodEnd: !!data.cancel_at_period_end,
    razorpayPaymentId: data.external_payment_id ?? null,
  }
}
