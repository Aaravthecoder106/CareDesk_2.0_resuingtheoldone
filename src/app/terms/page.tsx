import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms of Service for CareDesk, including medical disclaimer, subscription terms, acceptable use, and governing law.',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <article className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
            Legal & Compliance
          </p>
          <h1 className="mt-2 font-serif text-[42px] leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
            Terms of <span className="italic text-[#0F766E]">Service</span>
          </h1>

          <div className="mt-6 rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-5 py-4 text-[14px] text-[#475569] space-y-1">
            <p><strong className="text-[#0F172A]">Effective Date:</strong> {LEGAL.effectiveDate}</p>
            <p><strong className="text-[#0F172A]">Website:</strong> {LEGAL.website}</p>
            <p>
              <strong className="text-[#0F172A]">Company:</strong> {LEGAL.brand} — Founded by {LEGAL.founder} ({LEGAL.udyamNumber}), {LEGAL.address}
            </p>
            <p className="text-[12px] text-[#94A3B8]">
              Indian INR billing account holder (Co-founder): {LEGAL.coFounder}
            </p>
          </div>

          <div className="mt-8 space-y-6 text-[16px] leading-relaxed text-[#475569]">
            <p>
              By accessing or using <strong className="text-[#0F172A]">{LEGAL.brand}</strong> ({LEGAL.website}),
              you agree to be bound by these Terms of Service. If you do not agree, please discontinue use of
              the platform.
            </p>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">1. Medical Disclaimer (Not Medical Advice)</h2>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-4 text-[14.5px] text-amber-950 space-y-2">
                <p>
                  <strong>{LEGAL.brand} is an informational wellness organizer and document-summarization tool — NOT a licensed medical device, healthcare provider, or diagnostic service.</strong>
                </p>
                <p>
                  AI-generated biomarker summaries, trend highlights, and medication notes are strictly for
                  educational and family communication purposes. Always consult a qualified, licensed physician
                  before changing medication, treatment, or care decisions. In an emergency, contact local
                  emergency services immediately.
                </p>
              </div>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">2. Service Description &amp; Accounts</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>{LEGAL.brand} enables patients and authorized caregivers to upload diagnostic lab reports, monitor trends, and share alerts via web (and WhatsApp where activated).</li>
                <li>You are responsible for safeguarding your account credentials and family pairing codes (<code className="text-[13px] bg-[#FAF8F4] px-1.5 py-0.5 rounded">CARE-XXX</code>), and sharing them only with trusted family members.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">3. Subscriptions, Billing &amp; Quotas</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong className="text-[#0F172A]">Starter (Free):</strong> Includes 1 patient profile, 1 caregiver, and introductory lab scan &amp; AI Q&amp;A allowances.</li>
                <li>
                  <strong className="text-[#0F172A]">Paid Tiers (Care Pro &amp; Family Max):</strong> Billed monthly or
                  annually in INR (via <strong>Razorpay</strong> for users in India) or USD (via{' '}
                  <strong>Dodo Payments</strong>, our Merchant of Record for international users), as listed on our{' '}
                  <Link href="/pricing" className="text-[#0F766E] hover:underline font-medium">Pricing</Link> page.
                </li>
                <li>Subscriptions renew automatically at the end of each billing cycle unless canceled before the renewal date.</li>
                <li>Fair-use monthly scan and AI question limits apply according to your active tier.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">4. Acceptable Use</h2>
              <p>You agree not to:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li>Upload fraudulent, unlawful, or third-party medical records without explicit patient consent.</li>
                <li>Attempt to bypass rate limits, scrape the platform, reverse-engineer API endpoints, or run automated bulk uploads.</li>
                <li>Use the service in any manner that violates applicable laws in India or your jurisdiction.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">5. Limitation of Liability</h2>
              <p>
                To the maximum extent permitted by applicable law, {LEGAL.brand}, its founder ({LEGAL.founder}),
                and affiliates shall not be liable for any indirect, incidental, consequential, or medical damages
                arising from your use of the service or reliance on AI-extracted summaries. Total aggregate
                liability for any claim shall not exceed the subscription fees paid by you in the preceding
                three (3) months.
              </p>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">6. Governing Law &amp; Contact</h2>
              <p>
                These Terms are governed by the laws of India, with exclusive jurisdiction vested in the
                competent courts of {LEGAL.jurisdiction}. For questions regarding these Terms, contact{' '}
                <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                  {LEGAL.email}
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </main>
      <LegalFooter />
    </div>
  )
}
