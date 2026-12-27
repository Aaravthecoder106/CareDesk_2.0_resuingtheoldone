'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Check, ArrowRight, ShieldCheck, Globe2, IndianRupee, Loader2 } from 'lucide-react'
import plansConfig from '@/config/plans.json'
import { useUser } from '@/components/auth-context'

type RegionKey = 'IN' | 'GLOBAL_NRI'
type IntervalKey = 'monthly' | 'yearly'
type PlanKey = 'free' | 'pro' | 'max'

interface PricingViewProps {
  initialRegion: RegionKey
}

const PLAN_ORDER: readonly PlanKey[] = ['free', 'pro', 'max']

const PLAN_DESCRIPTIONS: Record<PlanKey, string> = {
  free: 'Try CareDesk calmly with one loved one before upgrading.',
  pro: 'Ongoing peace of mind for families monitoring 1–2 parents.',
  max: 'Built for multi-parent households and sibling care teams.',
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Razorpay?: new (options: Record<string, any>) => { open: () => void }
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]')
    if (existing) {
      existing.addEventListener('load', () => resolve(true))
      existing.addEventListener('error', () => resolve(false))
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function PricingView({ initialRegion }: PricingViewProps) {
  const router = useRouter()
  const { user, isSignedIn } = useUser()
  const [region, setRegion] = useState<RegionKey>(initialRegion)
  const [interval, setInterval] = useState<IntervalKey>('monthly')
  const [loadingPlan, setLoadingPlan] = useState<PlanKey | null>(null)
  const [checkoutError, setCheckoutError] = useState('')

  const isIndia = region === 'IN'

  function formatPrice(planKey: PlanKey) {
    const pricing = plansConfig.plans[planKey].pricing[region]
    const amount = interval === 'monthly' ? pricing.monthly : pricing.yearly
    if (amount === 0) return isIndia ? '₹0' : '$0'
    return isIndia
      ? `₹${amount.toLocaleString('en-IN')}`
      : `$${amount.toFixed(2).replace(/\.00$/, '')}`
  }

  function yearlySavingsPercent(planKey: PlanKey) {
    const pricing = plansConfig.plans[planKey].pricing[region]
    if (pricing.monthly <= 0) return 0
    return Math.round(((pricing.monthly * 12 - pricing.yearly) / (pricing.monthly * 12)) * 100)
  }

  async function handleSelectPlan(planKey: PlanKey) {
    setCheckoutError('')

    if (planKey === 'free') {
      router.push(isSignedIn ? '/dashboard' : '/sign-up')
      return
    }

    if (!isSignedIn) {
      const currency = isIndia ? 'INR' : 'USD'
      router.push(`/sign-up?plan=${planKey}&interval=${interval}&currency=${currency}`)
      return
    }

    setLoadingPlan(planKey)
    try {
      if (isIndia) {
        const res = await fetch('/api/checkout/razorpay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planTier: planKey, interval }),
        })
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Could not start Razorpay checkout.')
        }

        const loaded = await loadRazorpayScript()
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Please check your connection.')
        }

        const rzp = new window.Razorpay({
          key: data.keyId,
          amount: data.amount,
          currency: data.currency,
          order_id: data.orderId,
          name: 'CareDesk',
          description: `${plansConfig.plans[planKey].name} (${interval})`,
          prefill: {
            name: user?.fullName || undefined,
            email: user?.email || undefined,
          },
          theme: { color: '#0F766E' },
          handler: () => {
            router.push('/dashboard/settings?billing=processing')
          },
          modal: {
            ondismiss: () => setLoadingPlan(null),
          },
        })
        rzp.open()
      } else {
        const res = await fetch('/api/checkout/dodo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planTier: planKey, interval }),
        })
        const data = await res.json()
        if (!res.ok || !data.checkout_url) {
          throw new Error(data.error || 'Could not start Dodo Payments checkout.')
        }
        window.location.assign(data.checkout_url)
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed. Please try again.')
      setLoadingPlan(null)
    }
  }

  return (
    <div className="mx-auto max-w-[1160px]">
      <div className="text-center max-w-2xl mx-auto">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
          Simple, Transparent Plans
        </p>
        <h1 className="mt-2 font-serif text-[44px] leading-[1.06] tracking-[-0.025em] sm:text-[58px]">
          Calm family care, <span className="italic text-[#0F766E]">priced fairly</span>
        </h1>
        <p className="mt-4 text-[16.5px] leading-relaxed text-[#475569]">
          Start with the Starter plan for web uploads and Care Code pairing. Upgrade when your family needs
          higher monthly scan limits, more caregivers, and long-term history.
        </p>

        {/* Controls */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center rounded-full bg-white border border-[#0F172A]/[0.08] p-1 shadow-[0_6px_20px_-10px_rgba(15,23,42,0.08)]"
          >
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
                interval === 'monthly'
                  ? 'bg-[#0F766E] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('yearly')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5 ${
                interval === 'yearly'
                  ? 'bg-[#0F766E] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Yearly
              <span
                className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-semibold ${
                  interval === 'yearly'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#0F766E]/10 text-[#0F766E]'
                }`}
              >
                Save ~{yearlySavingsPercent('pro')}%
              </span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Currency selector"
            className="inline-flex items-center rounded-full bg-white border border-[#0F172A]/[0.08] p-1 shadow-[0_6px_20px_-10px_rgba(15,23,42,0.08)]"
          >
            <button
              type="button"
              onClick={() => setRegion('IN')}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-1 ${
                isIndia ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <IndianRupee className="size-3.5" />
              INR (India)
            </button>
            <button
              type="button"
              onClick={() => setRegion('GLOBAL_NRI')}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-1 ${
                !isIndia ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Globe2 className="size-3.5" />
              USD (Global)
            </button>
          </div>
        </div>

        <p className="mt-3 text-[12.5px] text-[#64748B]">
          {isIndia
            ? 'Domestic INR payments processed securely via Razorpay (UPI, Autopay, Cards & Netbanking).'
            : 'International USD payments processed securely via Dodo Payments (Merchant of Record).'}
        </p>

        {checkoutError && (
          <div
            role="alert"
            className="mt-5 mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-900"
          >
            {checkoutError}
          </div>
        )}
      </div>

      {/* Plan Cards */}
      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3 items-stretch">
        {PLAN_ORDER.map((planKey) => {
          const plan = plansConfig.plans[planKey]
          const isPro = planKey === 'pro'
          const isBusy = loadingPlan === planKey
          const q = plan.quotas

          const features: { label: string; soon?: boolean }[] = [
            { label: `${q.max_patients} patient ${q.max_patients === 1 ? 'profile' : 'profiles'}` },
            {
              label:
                q.max_caregivers === -1
                  ? 'Unlimited paired caregivers'
                  : `Up to ${q.max_caregivers} paired ${q.max_caregivers === 1 ? 'caregiver' : 'caregivers'}`,
            },
            {
              label: `${q.pdf_scans_limit} lab report scans (${q.pdf_quota_period})`,
            },
            {
              label: `${q.ai_questions_limit} AI health Q&As (${q.ai_quota_period})`,
            },
            {
              label:
                q.history_retention_days === -1
                  ? 'Unlimited longitudinal history'
                  : `${q.history_retention_days}-day report history`,
            },
          ]

          if (q.whatsapp_pdf_forwarding) {
            features.push({ label: 'WhatsApp lab forwarding & alerts', soon: true })
          }
          if (q.doctor_summary_export) {
            features.push({ label: 'Doctor-ready summary PDF export' })
          }

          return (
            <div
              key={planKey}
              className={`relative rounded-3xl p-8 flex flex-col justify-between transition-all ${
                isPro
                  ? 'bg-[#0F172A] text-white border border-[#0F172A] shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)]'
                  : 'bg-white text-[#0F172A] border border-[#0F172A]/[0.08] shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 min-h-[26px]">
                  <h2 className="font-serif text-[28px] leading-tight">{plan.name}</h2>
                  {plan.badge && (
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-[0.08em] px-2.5 py-1 rounded-full ${
                        isPro
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-[#0F766E]/10 text-[#0F766E]'
                      }`}
                    >
                      {planKey === 'max' ? 'Family' : plan.badge}
                    </span>
                  )}
                </div>

                <p
                  className={`mt-2 text-[14px] leading-relaxed ${
                    isPro ? 'text-slate-300' : 'text-[#64748B]'
                  }`}
                >
                  {PLAN_DESCRIPTIONS[planKey]}
                </p>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="font-serif text-[48px] leading-none tracking-[-0.03em]">
                    {formatPrice(planKey)}
                  </span>
                  <span className={`text-[14px] ${isPro ? 'text-slate-400' : 'text-[#64748B]'}`}>
                    {plan.pricing[region].monthly === 0
                      ? 'forever'
                      : interval === 'monthly'
                        ? '/ month'
                        : '/ year'}
                  </span>
                </div>

                {interval === 'yearly' && plan.pricing[region].monthly > 0 && (
                  <p className={`mt-1 text-[12.5px] ${isPro ? 'text-teal-300' : 'text-[#0F766E]'}`}>
                    Save {yearlySavingsPercent(planKey)}% vs monthly billing
                  </p>
                )}

                <ul className="mt-7 space-y-3 text-[14px]">
                  {features.map((item) => (
                    <li key={item.label} className="flex items-start gap-2.5">
                      <Check
                        className={`size-4 shrink-0 mt-0.5 ${
                          isPro ? 'text-teal-400' : 'text-[#0F766E]'
                        }`}
                      />
                      <span className={isPro ? 'text-slate-200' : 'text-[#334155]'}>
                        {item.label}
                        {item.soon && (
                          <span
                            className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.04em] ${
                              isPro
                                ? 'bg-white/10 text-teal-200'
                                : 'bg-[#FAF8F4] text-[#64748B] border border-[#0F172A]/[0.08]'
                            }`}
                          >
                            Coming soon
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-current/10">
                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => handleSelectPlan(planKey)}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold transition-all active:scale-[0.98] disabled:opacity-60 ${
                    isPro
                      ? 'bg-[#0F766E] text-white hover:bg-[#0D655E]'
                      : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  <span>
                    {planKey === 'free' ? 'Start with Starter' : `Choose ${plan.name}`}
                  </span>
                  {!isBusy && <ArrowRight className="size-4" />}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Trust & Policy Strip */}
      <div className="mt-10 rounded-2xl bg-white border border-[#0F172A]/[0.08] px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13.5px] text-[#475569]">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="size-5 text-[#0F766E] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#0F172A]">7-day first-time refund guarantee</strong> (under 5 paid scans).
            Cancel anytime from Account Settings. Domestic INR via Razorpay · International USD via Dodo Payments.
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0 text-[13px] font-medium">
          <Link href="/refund-policy" className="text-[#0F766E] hover:underline">
            Refund Policy
          </Link>
          <Link href="/terms" className="text-[#0F766E] hover:underline">
            Terms
          </Link>
        </div>
      </div>
    </div>
  )
}
