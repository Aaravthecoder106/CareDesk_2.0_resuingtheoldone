'use client'

import Link from 'next/link'
import { Show } from '@/components/auth-context'
import { Logo } from '@/components/logo'
import { useState, useRef } from 'react'
import {
  Menu,
  X,
  Upload,
  Loader2,
  Shield,
  User,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Activity,
  Ticket,
  Copy,
  Check,
  Lock,
  Bell,
  Pill,
  FileText,
  Users,
  HeartPulse,
  ArrowUpRight,
} from 'lucide-react'

const TRUST_ITEMS = [
  'Row-level encrypted storage',
  'Zero-guess lab extraction',
  '10-second Care Code pairing',
  'Multi-patient switching',
  '100% free & unlimited',
]

const SAMPLE_LAB_TRANSLATIONS = [
  {
    raw: 'HbA1c (Glycated Hb)',
    value: '5.6%',
    range: '4.0 – 5.6%',
    status: 'Optimal',
    tone: 'emerald' as const,
    note: 'Steady 90-day glucose average',
  },
  {
    raw: 'LDL Cholesterol',
    value: '142 mg/dL',
    range: '< 100 mg/dL',
    status: 'Elevated',
    tone: 'amber' as const,
    note: 'Worth reviewing at next visit',
  },
  {
    raw: 'Vitamin D, 25-OH',
    value: '21 ng/mL',
    range: '30 – 100 ng/mL',
    status: 'Low',
    tone: 'rose' as const,
    note: 'Discuss supplementation with doctor',
  },
]

const SAMPLE_MEDS = [
  { name: 'Lisinopril', dose: '10 mg', timing: 'Morning · Once daily', status: 'Verified' },
  { name: 'Metformin ER', dose: '500 mg', timing: 'With dinner', status: 'Active' },
  { name: 'Vitamin D3', dose: '2,000 IU', timing: 'After breakfast', status: 'Suggested' },
]

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [copiedDemo, setCopiedDemo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleAnalyzeFile(file: File) {
    setUploading(true)
    setUploadError('')

    try {
      const res = await sendAnalyzeRequest(file)

      if (res.status === 413) {
        setUploadError('This file is too large to upload. Please try a smaller file (under 20 MB).')
        setUploading(false)
        return
      }

      const text = await res.text()
      let data: { token?: string | null; inline?: boolean; error?: string } = {}
      try {
        data = text ? JSON.parse(text) : {}
      } catch {
        setUploadError(`Upload failed: unexpected server response (HTTP ${res.status}). Please try again.`)
        setUploading(false)
        return
      }

      if (data.token) {
        window.location.href = `/preview/${data.token}`
      } else if (data.inline) {
        sessionStorage.setItem('previewData', JSON.stringify(data))
        window.location.href = '/preview/inline'
      } else {
        setUploadError(data.error || 'Analysis failed. Please try again.')
        setUploading(false)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Network error'
      setUploadError(`Upload failed: ${msg}`)
      setUploading(false)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleAnalyzeFile(file)
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleAnalyzeFile(file)
  }

  function handleCopyDemoCode() {
    navigator.clipboard?.writeText('CARE-782').catch(() => {})
    setCopiedDemo(true)
    setTimeout(() => setCopiedDemo(false), 2000)
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A] overflow-x-hidden selection:bg-[#0F766E]/15 selection:text-[#0F172A]">
      {/* Floating Capsule Navigation */}
      <header className="fixed top-0 inset-x-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto max-w-[1160px] mx-auto rounded-full bg-[#FAF8F4]/80 backdrop-blur-xl border border-[#0F172A]/[0.08] shadow-[0_8px_30px_rgba(15,23,42,0.06)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5">
            <Link href="/" className="flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E] rounded-md">
              <Logo size="md" />
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.08em] uppercase bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/15">
              <span className="size-1.5 rounded-full bg-[#0F766E]" />
              Free Beta
            </span>
          </div>

          <div className="hidden md:flex items-center gap-1 text-[14px] font-medium text-[#475569]">
            <a
              href="#features"
              className="px-3.5 py-1.5 rounded-full hover:text-[#0F172A] hover:bg-[#0F172A]/[0.04] transition-colors"
            >
              Platform
            </a>
            <a
              href="#how-it-works"
              className="px-3.5 py-1.5 rounded-full hover:text-[#0F172A] hover:bg-[#0F172A]/[0.04] transition-colors"
            >
              Care Code
            </a>
            <a
              href="#for-caregivers"
              className="px-3.5 py-1.5 rounded-full hover:text-[#0F172A] hover:bg-[#0F172A]/[0.04] transition-colors"
            >
              For Caregivers
            </a>
          </div>

          <div className="flex items-center gap-2">
            <Show when="signed-out">
              <Link
                href="/sign-in"
                className="hidden sm:inline-flex text-[14px] font-medium text-[#334155] hover:text-[#0F172A] px-3 py-1.5 rounded-full transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex items-center gap-1.5 bg-[#0F172A] text-[#FAF8F4] hover:bg-[#1E293B] px-4 sm:px-5 py-2 rounded-full text-[13px] sm:text-[14px] font-semibold transition-all shadow-sm active:scale-[0.98]"
              >
                <span>Get started</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 bg-[#0F172A] text-[#FAF8F4] hover:bg-[#1E293B] px-4 sm:px-5 py-2 rounded-full text-[13px] sm:text-[14px] font-semibold transition-all shadow-sm active:scale-[0.98]"
              >
                <span>Dashboard</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Show>

            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle navigation menu"
              className="md:hidden size-9 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-[#0F172A]/[0.05] transition-colors"
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </nav>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="pointer-events-auto md:hidden max-w-[1160px] mx-auto mt-2 rounded-3xl bg-[#FAF8F4]/95 backdrop-blur-xl border border-[#0F172A]/[0.08] shadow-xl p-4 space-y-1">
            <a
              href="#features"
              onClick={() => setMenuOpen(false)}
              className="block px-4 py-2.5 rounded-2xl text-[15px] font-medium text-[#334155] hover:bg-[#0F172A]/[0.04]"
            >
              Platform
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMenuOpen(false)}
              className="block px-4 py-2.5 rounded-2xl text-[15px] font-medium text-[#334155] hover:bg-[#0F172A]/[0.04]"
            >
              Care Code
            </a>
            <a
              href="#for-caregivers"
              onClick={() => setMenuOpen(false)}
              className="block px-4 py-2.5 rounded-2xl text-[15px] font-medium text-[#334155] hover:bg-[#0F172A]/[0.04]"
            >
              For Caregivers
            </a>
            <Show when="signed-out">
              <Link
                href="/sign-in"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-2.5 rounded-2xl text-[15px] font-semibold text-[#0F766E] hover:bg-[#0F766E]/[0.06]"
              >
                Sign in
              </Link>
            </Show>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative pt-28 sm:pt-36 pb-16 sm:pb-24 px-4 sm:px-6 md:px-10 overflow-hidden">
          {/* Subtle organic background washes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 cd-grid-pattern [mask-image:radial-gradient(ellipse_75%_65%_at_50%_15%,#000_40%,transparent_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 right-[-10%] w-[520px] h-[520px] rounded-full bg-[#0F766E]/[0.09] blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-20 left-[-12%] w-[460px] h-[460px] rounded-full bg-[#0059bb]/[0.06] blur-[110px]"
          />

          <div className="relative max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Hero Left */}
            <div className="lg:col-span-6 space-y-7">
              <div className="cd-fade-up inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 border border-[#0F172A]/[0.08] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                <span className="flex size-2 rounded-full bg-[#0F766E] animate-pulse" />
                <span className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#334155]">
                  Caregiver &amp; Patient Health Intelligence
                </span>
              </div>

              <h1 className="cd-fade-up-delay-1 font-serif text-[clamp(2.75rem,5.4vw,4.65rem)] leading-[1.03] tracking-[-0.025em] text-[#0F172A]">
                Every lab report,
                <br />
                every vital trend —{' '}
                <span className="italic text-[#0F766E]">quietly connected.</span>
              </h1>

              <p className="cd-fade-up-delay-2 text-[16px] sm:text-[18px] leading-[1.65] text-[#475569] max-w-[520px]">
                Pair caregivers and patients in 10 seconds with a single Care Code. Upload lab PDFs, track biomarkers over time, and consult grounded AI together — in one calm workspace.
              </p>

              {/* Dual-Role Pathways */}
              <Show when="signed-out">
                <div className="cd-fade-up-delay-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-[540px]">
                  <Link
                    href="/sign-up?role=caregiver"
                    className="group relative rounded-2xl bg-[#0F172A] text-[#FAF8F4] p-5 flex flex-col justify-between min-h-[142px] border border-[#0F172A] shadow-[0_14px_30px_rgba(15,23,42,0.14)] hover:bg-[#1E293B] hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="size-9 rounded-xl bg-white/10 flex items-center justify-center">
                        <Shield className="size-4 text-[#5EEAD4]" />
                      </span>
                      <ArrowUpRight className="size-4 text-white/60 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                    <div className="mt-4">
                      <div className="text-[15px] font-semibold tracking-tight">I am a Caregiver</div>
                      <p className="text-[12.5px] text-white/70 mt-1 leading-snug">
                        Monitor vitals, medications &amp; critical AI alerts
                      </p>
                    </div>
                  </Link>

                  <Link
                    href="/sign-up?role=patient"
                    className="group relative rounded-2xl bg-white/90 text-[#0F172A] p-5 flex flex-col justify-between min-h-[142px] border border-[#0F172A]/[0.1] shadow-[0_6px_24px_rgba(15,23,42,0.04)] hover:border-[#0F766E]/50 hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="size-9 rounded-xl bg-[#0F766E]/10 flex items-center justify-center">
                        <User className="size-4 text-[#0F766E]" />
                      </span>
                      <ArrowUpRight className="size-4 text-[#64748B] group-hover:text-[#0F766E] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                    <div className="mt-4">
                      <div className="text-[15px] font-semibold tracking-tight">I am a Patient</div>
                      <p className="text-[12.5px] text-[#64748B] mt-1 leading-snug">
                        Upload reports &amp; pair with your caregiver
                      </p>
                    </div>
                  </Link>
                </div>

                {/* Instant Quick-Scan Dropzone */}
                <div className="cd-fade-up-delay-2 max-w-[540px] pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                        e.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                    className={`group rounded-2xl border border-dashed px-4 py-3.5 transition-all duration-200 cursor-pointer flex items-center gap-3.5 bg-white/60 hover:bg-white ${
                      dragOver
                        ? 'border-[#0F766E] bg-[#0F766E]/[0.06] scale-[1.01]'
                        : 'border-[#0F172A]/20 hover:border-[#0F766E]/60'
                    } ${uploading ? 'pointer-events-none opacity-75' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOver(true)
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => !uploading && fileInputRef.current?.click()}
                  >
                    <div className="size-10 rounded-xl bg-[#F1F5F9] group-hover:bg-[#0F766E]/10 flex items-center justify-center shrink-0 transition-colors">
                      {uploading ? (
                        <Loader2 className="size-4 text-[#0F766E] animate-spin" />
                      ) : (
                        <Upload className="size-4 text-[#334155] group-hover:text-[#0F766E] transition-colors" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                        {uploading ? 'Analyzing your report… (~10s)' : 'Try instant AI lab scan — no account needed'}
                      </p>
                      <p className="text-[12px] text-[#64748B] truncate">
                        Drop any blood panel or prescription PDF, JPG, or PNG
                      </p>
                    </div>
                    <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-[#F1F5F9] text-[#0F172A] group-hover:bg-[#0F172A] group-hover:text-white transition-colors">
                      Browse
                    </span>
                  </div>
                  {uploadError && (
                    <p className="mt-2 text-[12px] font-medium text-[#B91C1C]" role="alert">
                      {uploadError}
                    </p>
                  )}
                </div>
              </Show>

              <Show when="signed-in">
                <div className="cd-fade-up-delay-2 flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-2 bg-[#0F172A] text-[#FAF8F4] hover:bg-[#1E293B] px-7 py-3.5 rounded-full text-[15px] font-semibold shadow-lg transition-all active:scale-[0.98]"
                  >
                    <span>Open your dashboard</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </Show>
            </div>

            {/* Hero Right: Tactile Layered Health Preview */}
            <div className="lg:col-span-6 relative cd-fade-up-delay-1">
              {/* Soft halo */}
              <div
                aria-hidden="true"
                className="absolute inset-4 rounded-[2.5rem] bg-gradient-to-tr from-[#0F766E]/15 via-[#E2E8F0]/50 to-[#0059bb]/15 blur-2xl"
              />

              {/* Main editorial bento preview card */}
              <div className="relative rounded-[2rem] bg-white/95 backdrop-blur-xl border border-[#0F172A]/[0.08] shadow-[0_30px_80px_-20px_rgba(15,23,42,0.14)] p-5 sm:p-7 space-y-5">
                {/* Top bar */}
                <div className="flex items-center justify-between pb-4 border-b border-[#0F172A]/[0.06]">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex size-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full size-2.5 bg-emerald-500" />
                    </span>
                    <span className="text-[12px] font-semibold text-[#0F172A]">Live Pairing Active</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold text-[#0F766E] bg-[#0F766E]/[0.08] border border-[#0F766E]/20 px-2.5 py-1 rounded-full">
                    <Ticket className="size-3" />
                    <span>CARE-782</span>
                  </div>
                </div>

                {/* Patient profile header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="size-12 rounded-2xl bg-[#0F172A] text-[#FAF8F4] flex items-center justify-center font-serif text-[20px] shrink-0">
                      MM
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-[#0F172A] truncate">Margaret Miller</h2>
                        <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                          Patient
                        </span>
                      </div>
                      <p className="text-[12px] text-[#64748B] truncate mt-0.5">
                        Blood group O+ · Lisinopril 10 mg · Synced 2m ago
                      </p>
                    </div>
                  </div>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-full shrink-0">
                    <Activity className="size-3" />
                    Stable
                  </span>
                </div>

                {/* Biomarker sparkline cards */}
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {/* BP */}
                  <div className="rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] p-3 flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#64748B]">Blood Pressure</span>
                    <div className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-[17px] sm:text-[19px] font-semibold tracking-tight text-[#0F172A] tabular-nums">
                        122/80
                      </span>
                    </div>
                    <svg viewBox="0 0 80 22" className="w-full h-5 mt-2 overflow-visible" aria-hidden="true">
                      <path
                        d="M2 15 C 14 14, 22 9, 34 11 C 46 13, 56 6, 78 8"
                        fill="none"
                        stroke="#0F766E"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle cx="78" cy="8" r="2.8" fill="#0F766E" />
                    </svg>
                    <span className="text-[10px] font-semibold text-[#0F766E] mt-1">Optimal</span>
                  </div>

                  {/* Glucose */}
                  <div className="rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] p-3 flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#64748B]">Glucose</span>
                    <div className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-[17px] sm:text-[19px] font-semibold tracking-tight text-[#0F172A] tabular-nums">
                        98
                      </span>
                      <span className="text-[10px] text-[#64748B]">mg/dL</span>
                    </div>
                    <svg viewBox="0 0 80 22" className="w-full h-5 mt-2 overflow-visible" aria-hidden="true">
                      <path
                        d="M2 12 C 18 16, 30 7, 44 10 C 58 13, 66 11, 78 9"
                        fill="none"
                        stroke="#0059bb"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle cx="78" cy="9" r="2.8" fill="#0059bb" />
                    </svg>
                    <span className="text-[10px] font-semibold text-[#0059bb] mt-1">Normal</span>
                  </div>

                  {/* HbA1c */}
                  <div className="rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] p-3 flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#64748B]">HbA1c</span>
                    <div className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-[17px] sm:text-[19px] font-semibold tracking-tight text-[#0F172A] tabular-nums">
                        5.6%
                      </span>
                    </div>
                    <svg viewBox="0 0 80 22" className="w-full h-5 mt-2 overflow-visible" aria-hidden="true">
                      <path
                        d="M2 6 C 18 8, 30 12, 48 13 C 62 14, 70 15, 78 14"
                        fill="none"
                        stroke="#0F172A"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle cx="78" cy="14" r="2.8" fill="#0F172A" />
                    </svg>
                    <span className="text-[10px] font-semibold text-[#334155] mt-1">Improving</span>
                  </div>
                </div>

                {/* Grounded AI Health Consult preview */}
                <div className="rounded-2xl bg-[#F3F6F5] border border-[#0F766E]/15 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0F766E]">
                      <Sparkles className="size-3.5" />
                      Grounded AI Consult
                    </span>
                    <span className="text-[10.5px] text-[#64748B]">Citations verified</span>
                  </div>

                  <div className="flex justify-end">
                    <div className="bg-[#0F172A] text-[#FAF8F4] text-[12px] leading-snug px-3.5 py-2 rounded-2xl rounded-br-sm max-w-[85%]">
                      Is her BP medicine safe with this cough syrup?
                    </div>
                  </div>

                  <div className="flex justify-start">
                    <div className="bg-white border border-[#0F172A]/[0.07] text-[#1E293B] text-[12px] leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-bl-sm max-w-[92%] shadow-2xs">
                      Margaret takes <strong>Lisinopril 10 mg</strong>. Avoid syrups with pseudoephedrine as it can elevate blood pressure — opt for dextromethorphan-only relief and confirm with her doctor.
                    </div>
                  </div>
                </div>
              </div>

              {/* Subtle floating chip on desktop */}
              <div className="hidden lg:flex cd-float-slow absolute -bottom-5 -left-6 items-center gap-2.5 rounded-2xl bg-white border border-[#0F172A]/[0.08] shadow-[0_14px_35px_rgba(15,23,42,0.1)] px-4 py-2.5">
                <span className="size-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="size-4" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold text-[#0F172A]">14 biomarkers extracted</p>
                  <p className="text-[10.5px] text-[#64748B]">Zero-guess precision mode</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Minimal Trust Strip */}
        <section aria-label="Core principles" className="border-y border-[#0F172A]/[0.07] bg-white/60">
          <div className="max-w-[1220px] mx-auto px-4 sm:px-6 md:px-10 py-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
            {TRUST_ITEMS.map((item) => (
              <div key={item} className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#475569]">
                <span className="size-1.5 rounded-full bg-[#0F766E]/70" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Bento Grid Features Section */}
        <section id="features" className="py-20 sm:py-28 px-4 sm:px-6 md:px-10 max-w-[1220px] mx-auto">
          <div className="max-w-2xl mb-12 sm:mb-16">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E] block mb-3">
              The Platform
            </span>
            <h2 className="font-serif text-[clamp(2.1rem,4vw,3.35rem)] leading-[1.08] tracking-[-0.02em] text-[#0F172A]">
              Designed to replace confusion with <span className="italic text-[#0F766E]">clarity.</span>
            </h2>
            <p className="mt-4 text-[16px] text-[#475569] leading-relaxed">
              Dense hospital PDFs, scattered prescriptions, and anxious phone calls — organized into one quiet, intelligent record shared between patient and caregiver.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Large Bento Card 1: Plain-Language Lab Translation */}
            <div className="md:col-span-2 rounded-[1.75rem] bg-white border border-[#0F172A]/[0.08] p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] mb-3">
                  <FileText className="size-3.5" />
                  <span>Plain-Language Lab Translation</span>
                </div>
                <h3 className="font-serif text-[28px] sm:text-[32px] leading-[1.15] text-[#0F172A]">
                  Turn pathology sheets into answers you actually understand.
                </h3>
                <p className="mt-2 text-[14.5px] text-[#64748B] max-w-xl leading-relaxed">
                  Upload any PDF or photo. CareDesk extracts every biomarker with reference ranges, flags high or low readings cleanly, and summarizes what matters for your doctor.
                </p>
              </div>

              <div className="space-y-2.5">
                {SAMPLE_LAB_TRANSLATIONS.map((lab) => {
                  const badgeClass =
                    lab.tone === 'emerald'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                      : lab.tone === 'amber'
                        ? 'bg-amber-50 text-amber-800 border-amber-200/80'
                        : 'bg-rose-50 text-rose-700 border-rose-200/80'
                  return (
                    <div
                      key={lab.raw}
                      className="rounded-2xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-semibold text-[#0F172A]">{lab.raw}</span>
                          <span className="text-[11px] text-[#94A3B8] font-mono">Ref {lab.range}</span>
                        </div>
                        <p className="text-[12px] text-[#64748B] mt-0.5">{lab.note}</p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[15px] font-semibold text-[#0F172A] tabular-nums">{lab.value}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}>
                          {lab.status}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Bento Card 2: Critical AI Attention Alerts */}
            <div className="rounded-[1.75rem] bg-[#0F172A] text-[#FAF8F4] p-6 sm:p-8 flex flex-col justify-between gap-6 border border-[#0F172A]">
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5EEAD4] mb-3">
                  <Bell className="size-3.5" />
                  <span>Attention Alerts</span>
                </div>
                <h3 className="font-serif text-[28px] leading-[1.15]">
                  Know immediately when a value needs review.
                </h3>
                <p className="mt-2 text-[14px] text-white/70 leading-relaxed">
                  Out-of-range lab readings are automatically surfaced in your Caregiver Attention Box — ready to explore with AI.
                </p>
              </div>

              <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/20">
                    Needs Attention
                  </span>
                  <span className="text-[11px] text-white/50">Today</span>
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-white">LDL Cholesterol: 142 mg/dL</p>
                  <p className="text-[12px] text-white/65 mt-1 leading-snug">
                    Above previous 128 mg/dL reading. Suggested questions added to your consult brief.
                  </p>
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11.5px] font-semibold text-[#5EEAD4]">
                  <span>Review with AI Consult</span>
                  <ArrowRight className="size-3.5" />
                </div>
              </div>
            </div>

            {/* Bento Card 3: Prescription & Medication Sync */}
            <div className="rounded-[1.75rem] bg-white border border-[#0F172A]/[0.08] p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0059bb] mb-3">
                  <Pill className="size-3.5" />
                  <span>Medication Sync</span>
                </div>
                <h3 className="font-serif text-[28px] leading-[1.15] text-[#0F172A]">
                  Every prescription, neatly organized.
                </h3>
                <p className="mt-2 text-[14px] text-[#64748B] leading-relaxed">
                  Doses and schedules stay visible to both patient and caregiver so nothing slips through the cracks.
                </p>
              </div>

              <div className="space-y-2.5">
                {SAMPLE_MEDS.map((med) => (
                  <div
                    key={med.name}
                    className="rounded-xl bg-[#FAF8F4] border border-[#0F172A]/[0.06] px-3.5 py-2.5 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-[#0F172A]">
                        {med.name} <span className="font-normal text-[#64748B]">· {med.dose}</span>
                      </p>
                      <p className="text-[11px] text-[#64748B]">{med.timing}</p>
                    </div>
                    <span className="text-[10.5px] font-semibold text-[#0F766E] bg-[#0F766E]/[0.08] px-2 py-0.5 rounded-full">
                      {med.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Large Bento Card 4: 10-Second Care Code Pairing */}
            <div
              id="how-it-works"
              className="md:col-span-2 rounded-[1.75rem] bg-gradient-to-br from-[#EEF4F2] via-white to-[#EFF4FF] border border-[#0F172A]/[0.08] p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-8 scroll-mt-28"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] mb-3">
                    <Ticket className="size-3.5" />
                    <span>10-Second Care Code Pairing</span>
                  </div>
                  <h3 className="font-serif text-[28px] sm:text-[32px] leading-[1.15] text-[#0F172A]">
                    Connect like a game invite — no paperwork.
                  </h3>
                </div>

                {/* Interactive demo copy chip */}
                <button
                  type="button"
                  onClick={handleCopyDemoCode}
                  className="self-start sm:self-auto inline-flex items-center gap-2.5 rounded-full bg-white border border-[#0F172A]/[0.12] px-4 py-2 shadow-2xs hover:border-[#0F766E]/50 transition-colors cursor-pointer"
                >
                  <span className="font-mono text-[13px] font-bold tracking-wider text-[#0F172A]">CARE-782</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E]">
                    {copiedDemo ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copiedDemo ? 'Copied' : 'Try copy'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-white/85 border border-[#0F172A]/[0.07] p-4 space-y-2">
                  <span className="font-serif text-[26px] text-[#0F766E] leading-none block">01</span>
                  <h4 className="text-[14.5px] font-semibold text-[#0F172A]">Generate a Code</h4>
                  <p className="text-[12.5px] text-[#64748B] leading-relaxed">
                    Create a human-friendly room code like <code className="font-mono font-semibold text-[#0F172A]">CARE-782</code> in one click.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/85 border border-[#0F766E]/25 p-4 space-y-2 shadow-2xs">
                  <span className="font-serif text-[26px] text-[#0F766E] leading-none block">02</span>
                  <h4 className="text-[14.5px] font-semibold text-[#0F172A]">Share the Link</h4>
                  <p className="text-[12.5px] text-[#64748B] leading-relaxed">
                    Send it by message, SMS, or phone. The other person enters the code in their dashboard.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/85 border border-[#0F172A]/[0.07] p-4 space-y-2">
                  <span className="font-serif text-[26px] text-[#0F766E] leading-none block">03</span>
                  <h4 className="text-[14.5px] font-semibold text-[#0F172A]">Synced Instantly</h4>
                  <p className="text-[12.5px] text-[#64748B] leading-relaxed">
                    Reports, biomarker charts, AI health consults, and direct care messages unlock immediately.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Editorial Caregiver Split */}
        <section
          id="for-caregivers"
          className="py-20 sm:py-24 px-4 sm:px-6 md:px-10 border-t border-[#0F172A]/[0.07] bg-white/60 scroll-mt-24"
        >
          <div className="max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E] block">
                For Families &amp; Caregivers
              </span>
              <blockquote className="font-serif italic text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.15] text-[#0F172A] tracking-[-0.02em]">
                &ldquo;Peace of mind shouldn&apos;t wait for the next clinic appointment.&rdquo;
              </blockquote>
              <p className="text-[16px] text-[#475569] leading-relaxed max-w-xl">
                Whether you live ten minutes away or across time zones, CareDesk keeps caregivers and patients looking at the exact same verified health record — without endless phone tag.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="size-4 text-[#0F766E] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[14px] font-semibold text-[#0F172A]">Multi-patient switching</h4>
                    <p className="text-[13px] text-[#64748B]">Toggle between parents in one click from your hub.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="size-4 text-[#0F766E] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[14px] font-semibold text-[#0F172A]">Direct care messaging</h4>
                    <p className="text-[13px] text-[#64748B]">Share quick notes and follow-ups beside alerts.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="size-4 text-[#0F766E] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[14px] font-semibold text-[#0F172A]">Grounded AI answers</h4>
                    <p className="text-[13px] text-[#64748B]">Every response pulls from actual uploaded records.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="size-4 text-[#0F766E] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[14px] font-semibold text-[#0F172A]">Library password lock</h4>
                    <p className="text-[13px] text-[#64748B]">Optional extra PIN gate for sensitive medical files.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-[2rem] bg-[#FAF8F4] border border-[#0F172A]/[0.08] p-7 sm:p-8 space-y-6 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.08)]">
                <div className="flex items-center gap-3">
                  <span className="size-11 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                    <Lock className="size-5" />
                  </span>
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#0F172A]">Private by Architecture</h3>
                    <p className="text-[12.5px] text-[#64748B]">Isolated per authorized Care Circle</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white border border-[#0F172A]/[0.06] p-4">
                    <HeartPulse className="size-4 text-[#0F766E] mb-2" />
                    <div className="font-serif text-[26px] text-[#0F172A] leading-none">RLS</div>
                    <p className="text-[11.5px] text-[#64748B] mt-1">Row-level isolation</p>
                  </div>
                  <div className="rounded-2xl bg-white border border-[#0F172A]/[0.06] p-4">
                    <Users className="size-4 text-[#0059bb] mb-2" />
                    <div className="font-serif text-[26px] text-[#0F172A] leading-none">1 : 1+</div>
                    <p className="text-[11.5px] text-[#64748B] mt-1">Patient to Caregivers</p>
                  </div>
                </div>

                <p className="text-[13px] text-[#475569] leading-relaxed border-t border-[#0F172A]/[0.07] pt-4">
                  Every uploaded report, lab metric, and chat message is accessible strictly to the patient and the caregiver they approved via Care Code.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Closing Dark Obsidian CTA */}
        <section className="py-16 sm:py-24 px-4 sm:px-6 md:px-10">
          <div className="max-w-[1220px] mx-auto relative overflow-hidden rounded-[2.25rem] bg-[#0F172A] text-[#FAF8F4] px-6 sm:px-12 py-16 sm:py-20 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[320px] rounded-full bg-[#0F766E]/30 blur-[100px]"
            />
            <div className="relative max-w-2xl mx-auto space-y-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5EEAD4]">
                100% Free &amp; Unlimited
              </span>
              <h2 className="font-serif text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.06] tracking-[-0.02em]">
                Built for the people looking out for the ones they <span className="italic text-[#5EEAD4]">love.</span>
              </h2>
              <p className="text-[15.5px] sm:text-[17px] text-white/70 max-w-lg mx-auto leading-relaxed">
                Start in under a minute — upload your first report or generate a Care Code to pair with family.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Link
                  href="/sign-up?role=caregiver"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#FAF8F4] text-[#0F172A] hover:bg-white px-7 py-3.5 rounded-full text-[14.5px] font-semibold transition-all shadow-lg active:scale-[0.98]"
                >
                  <span>Start as Caregiver</span>
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/sign-up?role=patient"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/10 text-white hover:bg-white/15 border border-white/20 px-7 py-3.5 rounded-full text-[14.5px] font-semibold transition-all active:scale-[0.98]"
                >
                  <span>Start as Patient</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Columnar Footer */}
      <footer className="border-t border-[#0F172A]/[0.08] bg-[#FAF8F4] px-4 sm:px-6 md:px-10 py-12">
        <div className="max-w-[1220px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-3">
            <Logo size="md" />
            <p className="text-[13.5px] text-[#64748B] max-w-sm leading-relaxed">
              Connected health intelligence for caregivers and patients. Clear lab summaries, grounded AI guidance, and calm peace of mind.
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-[13.5px]">
            <p className="font-semibold text-[#0F172A]">Product</p>
            <div className="flex flex-col gap-2 text-[#64748B]">
              <a href="#features" className="hover:text-[#0F172A] transition-colors">Platform</a>
              <a href="#how-it-works" className="hover:text-[#0F172A] transition-colors">Care Code</a>
              <a href="#for-caregivers" className="hover:text-[#0F172A] transition-colors">For Caregivers</a>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-[13.5px]">
            <p className="font-semibold text-[#0F172A]">Get Started</p>
            <div className="flex flex-col gap-2 text-[#64748B]">
              <Link href="/sign-up?role=caregiver" className="hover:text-[#0F172A] transition-colors">Caregiver Sign Up</Link>
              <Link href="/sign-up?role=patient" className="hover:text-[#0F172A] transition-colors">Patient Sign Up</Link>
              <Link href="/sign-in" className="hover:text-[#0F172A] transition-colors">Sign In</Link>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-[13.5px]">
            <p className="font-semibold text-[#0F172A]">Company</p>
            <div className="flex flex-col gap-2 text-[#64748B]">
              <Link href="/about" className="hover:text-[#0F172A] transition-colors">About Us</Link>
              <Link href="/privacy" className="hover:text-[#0F172A] transition-colors">Privacy Policy</Link>
            </div>
          </div>
        </div>

        <div className="max-w-[1220px] mx-auto mt-10 pt-6 border-t border-[#0F172A]/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#94A3B8]">
          <span>© {new Date().getFullYear()} CareDesk. All rights reserved.</span>
          <span>Informational AI summaries — always consult a licensed physician for medical decisions.</span>
        </div>
      </footer>
    </div>
  )
}

/** Above this size, upload in slices to stay under host request-body limits. */
const CHUNK_THRESHOLD = 3 * 1024 * 1024
const CHUNK_SIZE = 3 * 1024 * 1024

async function sendAnalyzeRequest(file: File): Promise<Response> {
  if (file.size <= CHUNK_THRESHOLD) {
    const formData = new FormData()
    formData.append('file', file)
    return fetch('/api/public/analyze', { method: 'POST', body: formData })
  }

  const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const total = Math.ceil(file.size / CHUNK_SIZE)

  for (let index = 0; index < total; index++) {
    const blob = file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE)
    const formData = new FormData()
    formData.append('file', blob, file.name)
    if (index === total - 1) {
      formData.append('fileName', file.name)
      formData.append('mimeType', file.type)
    }

    const res = await fetch('/api/public/analyze', {
      method: 'POST',
      body: formData,
      headers: {
        'X-Upload-Id': uploadId,
        'X-File-Index': String(index),
        'X-File-Total': String(total),
      },
    })

    if (index < total - 1) {
      if (!res.ok) return res
      continue
    }
    return res
  }

  throw new Error('Chunked upload failed')
}
