import Link from 'next/link'
import { LEGAL } from '@/lib/legal'

export function LegalFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-[#0F172A]/[0.08] bg-[#FAF8F4] px-4 py-10 sm:px-6 lg:px-8 mt-12">
      <div className="mx-auto max-w-[1220px] space-y-6">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <Link href="/" className="text-[15px] font-semibold text-[#0F172A]">
              {LEGAL.brand}
            </Link>
            <p className="text-[12.5px] text-[#64748B]">
              Founded by {LEGAL.founder} · {LEGAL.address}
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#475569]"
          >
            <Link href="/pricing" className="hover:text-[#0F172A] transition-colors">
              Pricing
            </Link>
            <Link href="/about" className="hover:text-[#0F172A] transition-colors">
              About Us
            </Link>
            <Link href="/privacy" className="hover:text-[#0F172A] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#0F172A] transition-colors">
              Terms of Service
            </Link>
            <Link href="/refund-policy" className="hover:text-[#0F172A] transition-colors">
              Refund Policy
            </Link>
            <Link href="/contact" className="hover:text-[#0F172A] transition-colors">
              Contact
            </Link>
          </nav>
        </div>

        <div className="border-t border-[#0F172A]/[0.06] pt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11.5px] text-[#94A3B8]">
          <div className="space-y-0.5">
            <p>
              © {year} {LEGAL.brand}. All rights reserved.{' '}
              <span className="text-[#94A3B8]/80">
                Udyam: {LEGAL.udyamNumber} · Legal billing holder (Co-founder): {LEGAL.coFounder}.
              </span>
            </p>
          </div>
          <p className="sm:text-right">
            Informational wellness tool — not medical diagnosis or advice.{' '}
            <a
              href={`mailto:${LEGAL.email}`}
              className="underline decoration-[#0F172A]/15 hover:text-[#475569] transition-colors"
            >
              {LEGAL.email}
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
