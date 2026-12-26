import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'About CareDesk',
  description:
    'CareDesk connects caregivers and patients with clear lab report summaries, trend tracking, and calm family health monitoring.',
}

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <article className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
            Our Story
          </p>
          <h1 className="mt-2 font-serif text-[44px] leading-[1.08] tracking-[-0.025em] sm:text-[54px]">
            About <span className="italic text-[#0F766E]">CareDesk</span>
          </h1>
          <div className="mt-8 space-y-6 text-[16.5px] leading-relaxed text-[#475569]">
            <p>
              CareDesk was built on a simple belief: families should be able to stay close to a parent&apos;s
              or loved one&apos;s health without chasing scattered PDFs or translating dense medical jargon —
              even when living miles away.
            </p>
            <p>
              With a 10-second Care Code pairing flow, patients upload lab reports or prescriptions once, and
              connected caregivers immediately see organized biomarker trends, gentle drift alerts, and
              plain-language summaries in one calm dashboard.
            </p>
            <h2 className="font-serif text-[28px] text-[#0F172A] pt-2">Our Vision</h2>
            <p>
              We envision calm, proactive family monitoring where every caregiver knows their loved ones are
              okay — and walks into every doctor visit prepared with clear history rather than guesswork.
            </p>
            <div className="rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-5 py-4 space-y-1.5 mt-4">
              <p className="text-[14.5px] text-[#0F172A]">
                <strong>{LEGAL.brand}</strong> · Founded by <strong>{LEGAL.founder}</strong>
              </p>
              <p className="text-[13px] text-[#64748B]">
                {LEGAL.address} ·{' '}
                <Link href="/contact" className="text-[#0F766E] hover:underline">Contact us</Link>
              </p>
              <p className="text-[12px] text-[#94A3B8]">
                Co-founder &amp; legal billing account holder (INR / Razorpay): {LEGAL.coFounder} · {LEGAL.udyamNumber}
              </p>
            </div>
          </div>
        </article>
      </main>
      <LegalFooter />
    </div>
  )
}
