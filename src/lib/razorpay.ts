import crypto from 'crypto'
import Razorpay from 'razorpay'
import { PLANS_CONFIG } from '@/lib/plans'

let _razorpay: Razorpay | null = null

function isConfigured(value: string | undefined): value is string {
  return !!value && value.trim().length > 0 && value !== 'placeholder'
}

export function isRazorpayConfigured(): boolean {
  return isConfigured(process.env.RAZORPAY_KEY_ID) && isConfigured(process.env.RAZORPAY_KEY_SECRET)
}

export function assertRazorpayConfigured() {
  if (!isRazorpayConfigured()) {
    throw new Error(
      'Razorpay is not configured: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.'
    )
  }
}

export function getRazorpay(): Razorpay {
  if (!_razorpay) {
    assertRazorpayConfigured()
    _razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID!,
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    })
  }
  return _razorpay
}

/**
 * Legacy-compatible plan metadata aligned with `src/config/plans.json`.
 */
export const PLANS = {
  free: {
    name: PLANS_CONFIG.plans.free.name,
    priceGlobal: '$0',
    priceIndia: '₹0',
    priceInPaise: 0,
    interval: null as null,
    maxReportsPerMonth: PLANS_CONFIG.plans.free.quotas.pdf_scans_limit,
    lifetimeCap: true,
    maxProfiles: PLANS_CONFIG.plans.free.quotas.max_patients,
    features: [
      '1 patient profile & 1 caregiver',
      '3 lifetime lab report scans',
      '3 lifetime AI health Q&As',
      '30-day report history',
    ],
  },
  pro_individual_monthly: {
    name: PLANS_CONFIG.plans.pro.name,
    priceGlobal: `$${PLANS_CONFIG.plans.pro.pricing.GLOBAL_NRI.monthly}/mo`,
    priceIndia: `₹${PLANS_CONFIG.plans.pro.pricing.IN.monthly}/mo`,
    priceInPaise: PLANS_CONFIG.plans.pro.pricing.IN.monthly * 100,
    interval: 'monthly' as const,
    maxReportsPerMonth: PLANS_CONFIG.plans.pro.quotas.pdf_scans_limit,
    lifetimeCap: false,
    maxProfiles: PLANS_CONFIG.plans.pro.quotas.max_patients,
    features: [
      '2 patient profiles & up to 3 caregivers',
      '20 lab report scans per month',
      '40 AI health Q&As per month',
      'Unlimited longitudinal history',
    ],
  },
  pro_individual_annual: {
    name: PLANS_CONFIG.plans.pro.name,
    priceGlobal: `$${PLANS_CONFIG.plans.pro.pricing.GLOBAL_NRI.yearly}/yr`,
    priceIndia: `₹${PLANS_CONFIG.plans.pro.pricing.IN.yearly.toLocaleString('en-IN')}/yr`,
    priceInPaise: PLANS_CONFIG.plans.pro.pricing.IN.yearly * 100,
    interval: 'yearly' as const,
    maxReportsPerMonth: PLANS_CONFIG.plans.pro.quotas.pdf_scans_limit,
    lifetimeCap: false,
    maxProfiles: PLANS_CONFIG.plans.pro.quotas.max_patients,
    features: [
      '2 patient profiles & up to 3 caregivers',
      '20 lab report scans per month',
      '40 AI health Q&As per month',
      'Unlimited longitudinal history',
    ],
  },
  family_monthly: {
    name: PLANS_CONFIG.plans.max.name,
    priceGlobal: `$${PLANS_CONFIG.plans.max.pricing.GLOBAL_NRI.monthly}/mo`,
    priceIndia: `₹${PLANS_CONFIG.plans.max.pricing.IN.monthly}/mo`,
    priceInPaise: PLANS_CONFIG.plans.max.pricing.IN.monthly * 100,
    interval: 'monthly' as const,
    maxReportsPerMonth: PLANS_CONFIG.plans.max.quotas.pdf_scans_limit,
    lifetimeCap: false,
    maxProfiles: PLANS_CONFIG.plans.max.quotas.max_patients,
    features: [
      '6 patient profiles & unlimited caregivers',
      '60 lab report scans per month',
      '200 AI health Q&As per month',
      'Unlimited longitudinal history',
    ],
  },
  family_annual: {
    name: PLANS_CONFIG.plans.max.name,
    priceGlobal: `$${PLANS_CONFIG.plans.max.pricing.GLOBAL_NRI.yearly}/yr`,
    priceIndia: `₹${PLANS_CONFIG.plans.max.pricing.IN.yearly.toLocaleString('en-IN')}/yr`,
    priceInPaise: PLANS_CONFIG.plans.max.pricing.IN.yearly * 100,
    interval: 'yearly' as const,
    maxReportsPerMonth: PLANS_CONFIG.plans.max.quotas.pdf_scans_limit,
    lifetimeCap: false,
    maxProfiles: PLANS_CONFIG.plans.max.quotas.max_patients,
    features: [
      '6 patient profiles & unlimited caregivers',
      '60 lab report scans per month',
      '200 AI health Q&As per month',
      'Unlimited longitudinal history',
    ],
  },
} as const

export type PlanTier =
  | 'free'
  | 'pro_individual_monthly'
  | 'pro_individual_annual'
  | 'family_monthly'
  | 'family_annual'

export type PaidTier = Exclude<PlanTier, 'free'>

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex, 'hex')
  const b = Buffer.from(receivedHex, 'hex')
  if (a.length === 0 || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/** Verify a Razorpay Checkout order signature using constant-time comparison. */
export function verifyRazorpaySignature(params: {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}): boolean {
  if (!isConfigured(process.env.RAZORPAY_KEY_SECRET)) return false
  const body = `${params.razorpay_order_id}|${params.razorpay_payment_id}`
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest('hex')
  return timingSafeHexEqual(expected, params.razorpay_signature)
}

/** Verify a Razorpay raw-body webhook signature using constant-time comparison. */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader || !isConfigured(process.env.RAZORPAY_WEBHOOK_SECRET)) return false
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest('hex')
  return timingSafeHexEqual(expected, signatureHeader)
}

export function getPlanLimits(tier: PlanTier = 'free') {
  const plan = PLANS[tier] ?? PLANS.free
  return {
    maxReportsPerMonth: plan.maxReportsPerMonth,
    lifetimeCap: plan.lifetimeCap,
    maxProfiles: plan.maxProfiles,
    isPro: tier !== 'free',
    isFamily: tier === 'family_monthly' || tier === 'family_annual',
  }
}
