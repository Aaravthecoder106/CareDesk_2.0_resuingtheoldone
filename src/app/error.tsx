'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Logo } from '@/components/logo'
import { RotateCcw, Home } from 'lucide-react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Unhandled application error:', error.digest ?? error.message)
  }, [error])

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#FAF8F4] px-6 text-center text-[#0F172A] overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 cd-grid-pattern [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,#000_30%,transparent_100%)]"
      />
      <div className="relative max-w-md space-y-5 rounded-3xl border border-[#0F172A]/[0.08] bg-white p-8 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.08)]">
        <Logo size="md" className="justify-center" />
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-700">
          Something went wrong
        </p>
        <h1 className="font-serif text-[38px] leading-[1.08] tracking-[-0.025em]">
          We hit a small <span className="italic text-[#0F766E]">snag.</span>
        </h1>
        <p className="text-[14.5px] text-[#475569] leading-relaxed">
          Your health data is completely safe. Try reloading this view or return home.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-6 py-2.5 text-[14px] font-semibold text-[#FAF8F4] hover:bg-[#1E293B] transition-all shadow-sm"
          >
            <RotateCcw className="size-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[#0F172A]/[0.12] bg-[#FAF8F4] px-6 py-2.5 text-[14px] font-semibold text-[#0F172A] hover:bg-white transition-all"
          >
            <Home className="size-4" />
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
