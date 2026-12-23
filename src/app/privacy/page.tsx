import { Header } from '@/components/header'
import Link from 'next/link'

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <h1 className="font-serif text-[44px] leading-[1.08] tracking-[-0.025em] sm:text-[54px]">Privacy <span className="italic text-[#0F766E]">Policy</span></h1>
          <div className="mt-8 space-y-6 text-[17px] leading-relaxed text-[#475569]">
            <p><strong className="text-[#0F172A]">Last Updated:</strong> July 2026</p>
            <p>
              At CareDesk, your privacy and data security are our highest priorities. Because we handle
              sensitive health information, we adhere strictly to robust data protection principles.
            </p>
            
            <h2 className="font-serif text-[30px] text-[#0F172A] pt-4">Data Isolation</h2>
            <p>
              Every user account is protected by strict Row-Level Security (RLS) policies at the database level.
              This means your data is mathematically isolated; no other user can access your reports or analytics unless
              you explicitly grant them permission through our Family Sharing feature.
            </p>

            <h2 className="font-serif text-[30px] text-[#0F172A] pt-4">AI Processing</h2>
            <p>
              We use advanced AI to analyze your reports. The data sent to the AI models is strictly used for
              generating your summaries and analytics. It is not used to train global models or shared with unauthorized
              third parties.
            </p>
            
            <h2 className="font-serif text-[30px] text-[#0F172A] pt-4">Family Sharing</h2>
            <p>
              If you choose to use the Family Sharing feature, you are explicitly opting in to share your
              aggregated analytics and health alerts with trusted individuals. You can revoke this access at any time.
            </p>
          </div>
        </div>
      </main>
      <footer className="border-t border-[#0F172A]/[0.08] px-4 py-8 sm:px-6 lg:px-8 mt-12">
        <div className="mx-auto flex max-w-[1220px] flex-col items-center justify-between gap-4 sm:flex-row">
          <span className="text-sm font-semibold text-[#0F172A]">CareDesk</span>
          <div className="flex gap-5 text-sm text-[#64748B]">
            <Link href="/about" className="hover:text-[#0F172A]">About Us</Link>
            <Link href="/privacy" className="hover:text-[#0F172A]">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
