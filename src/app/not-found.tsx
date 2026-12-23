import Link from 'next/link'
import { Logo } from '@/components/logo'
import { ArrowLeft } from 'lucide-react'

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#FAF8F4] px-6 text-center text-[#0F172A] overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 cd-grid-pattern [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,#000_30%,transparent_100%)]"
      />
      <div className="relative max-w-md space-y-5">
        <Logo size="md" className="justify-center" />
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Error 404
        </p>
        <h1 className="font-serif text-[52px] leading-[1.04] tracking-[-0.025em]">
          Page not <span className="italic text-[#0F766E]">found.</span>
        </h1>
        <p className="text-[15px] text-[#475569] leading-relaxed">
          The page you&rsquo;re looking for doesn&rsquo;t exist or may have moved.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-6 py-2.5 text-[14px] font-semibold text-[#FAF8F4] hover:bg-[#1E293B] transition-all shadow-sm"
          >
            <ArrowLeft className="size-4" />
            Back to Home
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center rounded-full border border-[#0F172A]/[0.12] bg-white px-6 py-2.5 text-[14px] font-semibold text-[#0F172A] hover:bg-[#F4F0E8] transition-all"
          >
            Open Dashboard
          </Link>
        </div>
      </div>
    </main>
  )
}
