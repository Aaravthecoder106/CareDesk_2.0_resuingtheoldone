import { Header } from '@/components/header'
import Link from 'next/link'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-12 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.06)]">
          <h1 className="font-serif text-[44px] leading-[1.08] tracking-[-0.025em] sm:text-[54px]">About <span className="italic text-[#0F766E]">CareDesk</span></h1>
          <div className="mt-8 space-y-6 text-[17px] leading-relaxed text-[#475569]">
            <p>
              CareDesk was founded on a simple principle: patients and their caregivers deserve
              full control and understanding of their medical data.
            </p>
            <p>
              Navigating healthcare is complicated enough without having to decipher complex medical
              jargon or dig through disorganized files. Our mission is to democratize health information
              using advanced AI, making it accessible, understandable, and actionable for everyone.
            </p>
            <h2 className="font-serif text-[30px] text-[#0F172A] pt-4">Our Vision</h2>
            <p>
              We envision a world where every individual feels empowered to make informed decisions
              about their health, supported by a system that explains rather than obscures.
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
