import type { Metadata } from 'next'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How CareDesk protects family health records, diagnostic lab PDFs, and caregiver pairing data under India’s DPDP Act, 2023 and international privacy standards.',
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <article className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
            Legal & Compliance
          </p>
          <h1 className="mt-2 font-serif text-[42px] leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
            Privacy <span className="italic text-[#0F766E]">Policy</span>
          </h1>

          <div className="mt-6 rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-5 py-4 text-[14px] text-[#475569] space-y-1">
            <p><strong className="text-[#0F172A]">Effective Date:</strong> {LEGAL.effectiveDate}</p>
            <p><strong className="text-[#0F172A]">Website:</strong> {LEGAL.website}</p>
            <p>
              <strong className="text-[#0F172A]">Contact Email:</strong>{' '}
              <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline">{LEGAL.email}</a>
            </p>
          </div>

          <div className="mt-8 space-y-6 text-[16px] leading-relaxed text-[#475569]">
            <p>
              <strong className="text-[#0F172A]">{LEGAL.brand}</strong> (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;), founded by{' '}
              <strong className="text-[#0F172A]">{LEGAL.founder}</strong> ({LEGAL.udyamNumber}) and headquartered at{' '}
              {LEGAL.address}, respects your privacy and is committed to protecting personal and family health
              information shared on our platform. This Privacy Policy explains how we collect, use, store, and
              protect your data in compliance with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023,
              and applicable international privacy standards.
            </p>
            <p className="text-[12.5px] text-[#94A3B8]">
              Domestic Indian INR payments on {LEGAL.brand} are processed via Razorpay under co-founder &amp; legal billing account holder {LEGAL.coFounder}.
            </p>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">1. Information We Collect</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-[#0F172A]">Account &amp; Contact Information:</strong> Name, email address,
                  optional phone number, and family pairing codes (<code className="text-[13px] bg-[#FAF8F4] px-1.5 py-0.5 rounded">CARE-XXX</code>).
                </li>
                <li>
                  <strong className="text-[#0F172A]">Health &amp; Lab Report Data:</strong> Diagnostic lab PDFs or images,
                  biomarker values (such as HbA1c, LDL cholesterol, glucose, vitamin levels), and medication notes
                  voluntarily uploaded by patients or authorized caregivers.
                </li>
                <li>
                  <strong className="text-[#0F172A]">Payment &amp; Billing Metadata:</strong> Subscription tier,
                  transaction IDs, billing currency, and referral codes (<code className="text-[13px] bg-[#FAF8F4] px-1.5 py-0.5 rounded">?ref=</code>).
                  We <strong>do not</strong> store full credit/debit card numbers or UPI PINs; all payments are
                  processed securely by <strong>Razorpay</strong> (domestic INR transactions) and{' '}
                  <strong>Dodo Payments</strong> (international USD transactions).
                </li>
                <li>
                  <strong className="text-[#0F172A]">Technical Logs:</strong> IP address (used for regional currency
                  display, abuse prevention, and rate-limiting), browser type, and device diagnostics.
                </li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">2. How We Use Your Information</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>To extract and summarize biomarker trends from uploaded lab reports using automated AI processing.</li>
                <li>To deliver health summaries and abnormal drift alerts between explicitly paired patients and caregivers.</li>
                <li>To enforce fair-use quotas, prevent abuse, and attribute creator referral commissions.</li>
                <li>To provide customer support and essential account or security notifications.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">3. Data Isolation &amp; Sub-Processors</h2>
              <p>
                We do <strong>not</strong> sell, rent, or trade your personal or medical data to advertisers,
                insurance companies, or data brokers. Every account is protected by database-level Row-Level
                Security (RLS), ensuring health records are accessible only to the patient and explicitly paired
                caregivers. We share data strictly with essential infrastructure providers bound by encryption
                and confidentiality obligations:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong className="text-[#0F172A]">Cloud Hosting &amp; Database:</strong> Vercel and Supabase (encrypted storage with RLS).</li>
                <li><strong className="text-[#0F172A]">AI Extraction &amp; Summaries:</strong> Google Gemini API (with automatic fallback providers such as Cloudflare Workers AI, Groq, or OpenRouter when primary capacity is rate-limited) strictly to parse user-uploaded reports and answer user queries.</li>
                <li><strong className="text-[#0F172A]">Payments:</strong> Razorpay (India / INR) and Dodo Payments (International / USD, Merchant of Record).</li>
                <li><strong className="text-[#0F172A]">Messaging (when enabled):</strong> Meta WhatsApp Cloud API, strictly for opted-in patient report forwarding and caregiver alerts.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">4. Data Security &amp; Retention</h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>Uploaded lab reports are stored in private, encrypted buckets accessible only through authorized sessions.</li>
                <li><strong className="text-[#0F172A]">Starter (Free) Tier:</strong> Lab history is retained for 30 days on paid-quota rollout unless upgraded.</li>
                <li><strong className="text-[#0F172A]">Care Pro &amp; Family Max:</strong> Retained until deleted by the user.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">5. Your Rights &amp; Data Deletion</h2>
              <p>
                You retain full ownership of your family&apos;s health records. You may revoke caregiver access at
                any time from Family settings, delete individual reports, or request permanent deletion of your
                account and all associated lab PDFs by emailing{' '}
                <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                  {LEGAL.email}
                </a>
                . All verified deletion requests are completed within 7 business days.
              </p>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">6. Age Requirement</h2>
              <p>
                {LEGAL.brand} is intended for adults (18+) managing personal or family wellness. Any access for a
                minor must occur under the supervision and verifiable consent of a parent or legal guardian.
              </p>
            </section>

            <section className="space-y-3 pt-2">
              <h2 className="font-serif text-[28px] text-[#0F172A]">7. Grievance Officer &amp; Contact</h2>
              <p>
                For privacy questions, DPDP inquiries, or data deletion requests, contact our Grievance Officer
                at{' '}
                <a href={`mailto:${LEGAL.email}`} className="text-[#0F766E] hover:underline font-medium">
                  {LEGAL.email}
                </a>{' '}
                or write to {LEGAL.brand}, {LEGAL.address}.
              </p>
            </section>
          </div>
        </article>
      </main>
      <LegalFooter />
    </div>
  )
}
