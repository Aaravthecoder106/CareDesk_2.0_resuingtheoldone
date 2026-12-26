import type { Metadata } from 'next'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy',
  description:
    'Transparent 7-day refund window, cancellation rules, and payout timelines for CareDesk subscriptions via Razorpay and Dodo Payments.',
}

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <article className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
            Billing & Fairness
          </p>
          <h1 className="mt-2 font-serif text-[42px] leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
            Refund &amp; <span className="italic text-[#0F766E]">Cancellation</span>
          </h1>

          <div className="mt-6 rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-5 py-4 text-[14px] text-[#475569] space-y-1">
            <p><strong className="text-[#0F172A]">Effective Date:</strong> {LEGAL.effectiveDate}</p>
            <p><strong className="text-[#0F172A]">Website:</strong> {LEGAL.website}</p>
            <p>
              <strong className="text-[#0F172A]">Billing Support:</strong>{' '}
              <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline">{LEGAL.email}</a>
            </p>
          </div>

          <div className="mt-8 space-y-6 text-[16px] leading-relaxed text-[#475569]">
            <p>
              We want every family using <strong className="text-[#0F172A]">{LEGAL.brand}</strong> to feel
              confident before paying. Because {LEGAL.brand} offers a <strong className="text-[#0F172A]">Forever Free Starter Tier</strong>{' '}
              to try the core experience first, our refund and cancellation terms are clear and straightforward.
            </p>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">1. Subscription Cancellation</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  You may cancel your <strong>Care Pro</strong> or <strong>Family Max</strong> subscription at any
                  time from <strong>Account Settings → Billing</strong>, or by emailing{' '}
                  <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                    {LEGAL.email}
                  </a>
                  .
                </li>
                <li>When you cancel, you will not be billed for future cycles, and you keep full paid access until the end of your current paid period.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">2. 7-Day Refund Window (First-Time Subscribers)</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  If you are not satisfied with your first paid subscription purchase, you may request a{' '}
                  <strong>100% full refund within 7 calendar days</strong> of your initial payment, provided fewer
                  than <strong>5 paid lab report scans</strong> were used during that period.
                </li>
                <li>
                  Email{' '}
                  <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                    {LEGAL.email}
                  </a>{' '}
                  from your registered email address with your payment receipt or transaction ID to submit a request.
                </li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">3. Non-Refundable Cases</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>Partial refunds are not provided for unused days after the initial 7-day window or mid-cycle cancellations of annual plans.</li>
                <li>Recurring renewal charges are non-refundable unless caused by a verified duplicate charge or billing error.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">4. Refund Processing Timeline</h2>
              <p>
                Approved refunds are initiated within <strong>2 business days</strong> back to your original
                payment method via <strong>Razorpay</strong> (UPI / Indian cards / Netbanking) or{' '}
                <strong>Dodo Payments</strong> (international cards / Apple Pay / Google Pay), and typically
                reflect in your account within <strong>5–10 business days</strong> depending on your bank.
              </p>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">5. Contact Us</h2>
              <p>
                For billing, invoice, or refund assistance, contact{' '}
                <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                  {LEGAL.email}
                </a>{' '}
                or call <a href={LEGAL.phoneHref} className="text-[#0F766E] hover:underline">{LEGAL.phoneDisplay}</a>.
              </p>
            </section>
          </div>
        </article>
      </main>
      <LegalFooter />
    </div>
  )
}
