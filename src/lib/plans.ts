import plansJson from '@/config/plans.json'

export type TierId = 'free' | 'pro' | 'max'
export type PaidTierId = Exclude<TierId, 'free'>
export type BillingInterval = 'monthly' | 'yearly'
export type BillingRegion = 'IN' | 'GLOBAL_NRI'
export type BillingGateway = 'dodo_payments' | 'razorpay'

export const PLANS_CONFIG = plansJson
export const AFFILIATE_COMMISSION_RATE = plansJson.affiliate_config.commission_rate
export const AFFILIATE_COOKIE_NAME = 'cd_ref'
export const AFFILIATE_COOKIE_MAX_AGE = plansJson.affiliate_config.attribution_window_days * 24 * 60 * 60

export const REF_SLUG_REGEX = /^[a-zA-Z0-9_-]{2,48}$/

/** Safe launch toggle: billing & hard quotas only activate when BILLING_ENABLED=true. */
export function isBillingEnabled(): boolean {
  return process.env.BILLING_ENABLED === 'true'
}

export function getPlanConfig(tier: TierId) {
  return PLANS_CONFIG.plans[tier]
}

export function getRazorpayAmountPaise(tier: PaidTierId, interval: BillingInterval): number {
  const inr = PLANS_CONFIG.plans[tier].pricing.IN[interval]
  return Math.round(inr * 100)
}

/** Minor currency units for Razorpay orders (paise for INR, cents for USD). */
export function getRazorpayOrderAmount(
  tier: PaidTierId,
  interval: BillingInterval,
  currency: 'INR' | 'USD'
): number {
  const region: BillingRegion = currency === 'INR' ? 'IN' : 'GLOBAL_NRI'
  return Math.round(PLANS_CONFIG.plans[tier].pricing[region][interval] * 100)
}

export function getDodoProductId(tier: PaidTierId, interval: BillingInterval): string | null {
  const envMap: Record<PaidTierId, Record<BillingInterval, string | undefined>> = {
    pro: {
      monthly: process.env.DODO_PRODUCT_PRO_MONTHLY,
      yearly: process.env.DODO_PRODUCT_PRO_YEARLY,
    },
    max: {
      monthly: process.env.DODO_PRODUCT_MAX_MONTHLY,
      yearly: process.env.DODO_PRODUCT_MAX_YEARLY,
    },
  }
  const fromEnv = envMap[tier][interval]
  if (fromEnv && fromEnv.trim() && fromEnv !== 'placeholder') return fromEnv.trim()
  return null
}

export function isValidPaidTier(value: unknown): value is PaidTierId {
  return value === 'pro' || value === 'max'
}

export function isValidInterval(value: unknown): value is BillingInterval {
  return value === 'monthly' || value === 'yearly'
}

export function getCurrentMonthPeriodKey(date = new Date()): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}
