import type { Metadata } from 'next'
import Link from 'next/link'
import { Mail, Phone, MapPin, ShieldCheck, Building2, Clock } from 'lucide-react'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Contact & Support',
  description:
    'Contact CareDesk support, billing help, and our Data Grievance Officer in Munger, Bihar, India.',
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
              Support &amp; Compliance
            </p>
            <h1 className="mt-2 font-serif text-[42px] leading-[1.08] tracking-[-0.025em] sm:text-[56px]">
              Contact <span className="italic text-[#0F766E]">CareDesk</span>
            </h1>
            <p className="mt-4 text-[16.5px] leading-relaxed text-[#475569]">
              Questions about pairing, family accounts, billing, refunds, or data privacy? Reach our team directly.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)] space-y-6">
              <h2 className="font-serif text-[26px] text-[#0F172A]">Direct Support</h2>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <Mail className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">Email</p>
                  <a
                    href={`mailto:${LEGAL.email}`}
                    className="text-[15.5px] font-semibold text-[#0F172A] hover:text-[#0F766E] transition-colors"
                  >
                    {LEGAL.email}
                  </a>
                  <p className="text-[13px] text-[#64748B] mt-0.5">Best for billing, refunds &amp; privacy requests.</p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <Phone className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">Phone</p>
                  <a
                    href={LEGAL.phoneHref}
                    className="text-[15.5px] font-semibold text-[#0F172A] hover:text-[#0F766E] transition-colors"
                  >
                    {LEGAL.phoneDisplay}
                  </a>
                  <p className="text-[13px] text-[#64748B] mt-0.5">India business support line.</p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <Clock className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">Response Window</p>
                  <p className="text-[15px] font-medium text-[#0F172A]">Within 1–2 business days</p>
                  <p className="text-[13px] text-[#64748B] mt-0.5">Monday – Saturday, 10:00 AM – 6:00 PM IST</p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)] space-y-6">
              <h2 className="font-serif text-[26px] text-[#0F172A]">Registered Business Details</h2>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <Building2 className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">Company &amp; Founder</p>
                  <p className="text-[15.5px] font-semibold text-[#0F172A]">{LEGAL.brand}</p>
                  <p className="text-[14px] text-[#475569]">Founder: {LEGAL.founder}</p>
                  <p className="text-[12px] text-[#94A3B8] mt-1">
                    Co-founder &amp; legal billing account holder (INR / Razorpay): {LEGAL.coFounder}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <MapPin className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">Registered Address</p>
                  <p className="text-[14.5px] text-[#0F172A] leading-relaxed">{LEGAL.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="size-10 shrink-0 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <ShieldCheck className="size-4.5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">MSME / Udyam Registration</p>
                  <p className="text-[14.5px] font-mono text-[#0F172A]">{LEGAL.udyamNumber}</p>
                  <p className="text-[13px] text-[#64748B] mt-0.5">
                    Data Grievance Officer reachable at{' '}
                    <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline">{LEGAL.email}</a>.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-2xl bg-white/80 border border-[#0F172A]/[0.06] px-6 py-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13.5px] text-[#475569]">
            <Link href="/pricing" className="hover:text-[#0F766E] transition-colors">View Plans &amp; Pricing</Link>
            <span className="text-[#CBD5E1]">·</span>
            <Link href="/privacy" className="hover:text-[#0F766E] transition-colors">Privacy Policy</Link>
            <span className="text-[#CBD5E1]">·</span>
            <Link href="/terms" className="hover:text-[#0F766E] transition-colors">Terms of Service</Link>
            <span className="text-[#CBD5E1]">·</span>
            <Link href="/refund-policy" className="hover:text-[#0F766E] transition-colors">Refund Policy</Link>
          </div>
        </div>
      </main>
      <LegalFooter />
    </div>
  )
}
