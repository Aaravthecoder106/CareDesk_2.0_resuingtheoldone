'use client'

import { useEffect, useId, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BellRing,
  CheckCircle2,
  Clock,
  FileUp,
  MessageCircle,
  Mic,
  ShieldCheck,
  X,
} from 'lucide-react'

const FEATURES = [
  {
    icon: FileUp,
    title: 'Forward PDFs & Photos',
    desc: 'Parents send a lab report PDF, prescription snap, or BP/sugar monitor photo straight on WhatsApp — no new app to learn.',
  },
  {
    icon: Mic,
    title: 'Voice Notes in Hindi & English',
    desc: 'Simply record a short voice message instead of typing small numbers. CareDesk transcribes and logs the reading.',
  },
  {
    icon: CheckCircle2,
    title: '1-Tap Confirmation Before Alerts',
    desc: 'Blurry photos never trigger false midnight panic. We reply “Logged BP 142/90 — correct?” before alerting family caregivers.',
  },
  {
    icon: BellRing,
    title: 'Gentle Check-Ins & Caregiver Alerts',
    desc: 'Respectful, timezone-aware reminders with quiet hours and a 7-day pause keep tracking consistent past week two.',
  },
] as const

export function WhatsAppComingSoon() {
  const pathname = usePathname()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  // Progressive-enhancement fallback for browsers without native `closedby="any"` (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    let pressedOutside = false
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close()
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  // Keep auth pages minimal and never obscure mobile bottom bar on dashboard
  const isDashboard = pathname?.startsWith('/dashboard')
  const isAuthPage = pathname?.startsWith('/sign-in') || pathname?.startsWith('/sign-up')
  if (isAuthPage) return null

  const openModal = () => {
    dialogRef.current?.showModal()
  }

  const closeModal = () => {
    dialogRef.current?.close()
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label="WhatsApp integration coming soon — view details"
        className={`print:hidden fixed ${
          isDashboard ? 'bottom-20 md:bottom-5' : 'bottom-5'
        } right-4 md:right-5 z-40 group flex items-center gap-2.5 rounded-full border border-[#0F766E]/25 bg-white/95 backdrop-blur-md pl-2 pr-3.5 py-2 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.18)] hover:border-[#0F766E]/45 hover:shadow-[0_16px_36px_-10px_rgba(15,118,110,0.25)] transition-all duration-200 cursor-pointer`}
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#0F766E] text-white shrink-0">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white"
          />
        </span>
        <span className="flex flex-col items-start leading-tight text-left">
          <span className="text-[12.5px] font-semibold text-[#0F172A]">WhatsApp</span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#0F766E]">
            Coming Soon
          </span>
        </span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = ''
        }}
        className="cd-modal m-auto w-[calc(100%-2rem)] max-w-xl max-h-[88dvh] overflow-y-auto rounded-3xl border border-[#0F172A]/10 bg-[#FAF8F4] p-0 text-[#0F172A] shadow-[0_32px_80px_-20px_rgba(15,23,42,0.28)]"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="relative p-6 sm:p-8">
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close WhatsApp details"
            className="absolute top-5 right-5 rounded-full p-2 text-[#64748B] hover:bg-[#0F172A]/5 hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-200 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-amber-900">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Coming Soon · WhatsApp Cloud API
          </div>

          <h1
            id={titleId}
            className="mt-3 pr-8 font-serif text-[32px] sm:text-[36px] leading-[1.08] tracking-[-0.02em] text-[#0F172A]"
          >
            Care for parents — right inside{' '}
            <span className="italic text-[#0F766E]">WhatsApp.</span>
          </h1>

          <p id={descId} className="mt-2.5 text-[14.5px] leading-relaxed text-[#475569]">
            Most parents never open a separate health app after week one. With CareDesk on WhatsApp,
            they can share updates in seconds from the chat app they already use every day.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-[#0F172A]/[0.08] bg-white p-4 shadow-[0_4px_16px_-10px_rgba(15,23,42,0.08)]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-[13.5px] font-semibold text-[#0F172A]">{title}</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#475569]">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#0F766E]/15 bg-[#0F766E]/[0.05] px-4 py-3 text-[12.5px] leading-relaxed text-[#334155]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E] mt-0.5" aria-hidden="true" />
            <span>
              <strong>Status:</strong> Completing official Meta Business Verification so WhatsApp
              stays reliable and encrypted. Until then, web report upload and Care Code family
              pairing work live today — WhatsApp will unlock automatically on Care Pro &amp; Family
              Max once approved.
            </span>
          </div>

          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
            <form method="dialog">
              <button
                type="submit"
                autoFocus
                className="w-full sm:w-auto rounded-full border border-[#0F172A]/15 bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#0F172A] hover:bg-[#F4F0E8] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </form>

            {!isDashboard && (
              <Link
                href="/sign-up"
                onClick={closeModal}
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-full bg-[#0F172A] px-5 py-2.5 text-[13.5px] font-semibold text-[#FAF8F4] hover:bg-[#1E293B] transition-colors"
              >
                Use Web App Now
              </Link>
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}
