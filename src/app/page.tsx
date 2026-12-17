'use client'

import Link from 'next/link'
import { BorderBeam } from 'border-beam'
import { Show } from '@/components/auth-context'
import { Logo } from '@/components/logo'
import { useLanguage } from '@/lib/i18n/language-context'
import { useState, useRef } from 'react'
import {
  Menu,
  X,
  Upload,
  Loader2,
  FileText,
  Shield,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Activity,
  MessageSquare,
  Users,
  Phone,
  BellRing,
  Mic,
} from 'lucide-react'

export default function Home() {
  useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [dragOver, setDragOver] = useState(false)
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
        setUploadError(`Upload failed: the server returned an unexpected response (HTTP ${res.status}). Please try again.`)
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

  return (
    <div className="min-h-screen bg-background text-on-surface overflow-x-hidden">
      {/* Navigation Shell */}
      <nav className="fixed top-0 w-full z-50 glass-panel-strong border-b border-white/50">
        <div className="flex justify-between items-center px-4 sm:px-6 md:px-16 py-3 sm:py-4 max-w-[1440px] mx-auto">
          <div className="flex items-center gap-3">
            <Logo size="md" />
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white tracking-wide uppercase">
              WhatsApp-First
            </span>
          </div>

          {/* Desktop nav links */}
          <div className="hidden md:flex space-x-6 lg:space-x-8 text-[15px]">
            <a
              className="text-on-surface-variant hover:text-secondary transition-colors px-3 py-2 rounded-lg font-medium"
              href="#how-it-works"
            >
              How It Works
            </a>
            <a
              className="text-on-surface-variant hover:text-secondary transition-colors px-3 py-2 rounded-lg font-medium"
              href="#for-caregivers"
            >
              For Caregivers
            </a>
            <a
              className="text-on-surface-variant hover:text-secondary transition-colors px-3 py-2 rounded-lg font-medium"
              href="#for-caregivers"
            >
              Daily AI Check-ins
            </a>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile hamburger */}
            <button
              className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-container transition-colors"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle menu"
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>

            <Show when="signed-out">
              <Link
                href="/sign-in"
                className="hidden sm:inline-flex text-[14px] font-medium text-secondary hover:text-primary px-3 py-2 transition-colors mr-1"
              >
                Sign In
              </Link>
              <Link
                href="/sign-up?role=caregiver"
                className="btn-primary-gradient px-4 sm:px-6 py-2 rounded-full font-bold text-[13px] sm:text-[14px] active:scale-95 transition-transform duration-200"
              >
                Start Free
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                href="/dashboard"
                className="btn-primary-gradient px-4 sm:px-6 py-2 rounded-full font-bold text-[13px] sm:text-[14px] active:scale-95 transition-transform duration-200"
              >
                Dashboard
              </Link>
            </Show>
          </div>
        </div>

        {/* Mobile menu dropdown */}
        {menuOpen && (
          <div className="md:hidden glass-panel-strong border-t border-white/30 px-4 py-3">
            <nav className="space-y-1">
              <a
                className="block text-on-surface-variant hover:text-secondary transition-colors px-3 py-2.5 rounded-lg text-[15px] font-medium"
                href="#how-it-works"
                onClick={() => setMenuOpen(false)}
              >
                How It Works
              </a>
              <a
                className="block text-on-surface-variant hover:text-secondary transition-colors px-3 py-2.5 rounded-lg text-[15px] font-medium"
                href="#for-caregivers"
                onClick={() => setMenuOpen(false)}
              >
                For Caregivers
              </a>
              <Link
                href="/sign-in"
                className="block text-secondary font-semibold px-3 py-2.5 text-[15px]"
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </Link>
            </nav>
          </div>
        )}
      </nav>

      <main>
        {/* Hero Section */}
        <section className="pt-[95px] sm:pt-[115px] pb-12 sm:pb-20 px-4 sm:px-6 md:px-16 max-w-[1440px] mx-auto relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center min-h-[50vh] sm:min-h-[70vh]">
            {/* Hero Left Content (7 Cols) */}
            <div className="flex flex-col items-start z-10 lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel border border-emerald-400/50 mb-4 sm:mb-6 shadow-sm">
                <span className="flex size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[11px] sm:text-[12px] font-bold tracking-[0.08em] uppercase text-deep-navy">
                  Zero App Setup For Elderly Parents
                </span>
              </div>

              <h1 className="text-[30px] leading-[38px] sm:text-[38px] sm:leading-[46px] md:text-[46px] md:leading-[56px] font-extrabold text-deep-navy mb-4 sm:mb-5 tracking-tight">
                Care For Your Parents,<br />
                <span className="gradient-text">Right From Their WhatsApp.</span>
              </h1>

              <p className="text-[15px] sm:text-[17px] leading-[26px] sm:leading-[30px] text-on-surface-variant mb-6 sm:mb-8 max-w-xl">
                Elders never need to install an app or remember passwords. Enter their WhatsApp number, they tap <strong>YES</strong> to confirm, and CareDesk AI checks in daily while turning their photos, PDFs, and voice notes into your real-time health dashboard.
              </p>

              {/* Primary Caregiver CTA + Elder WhatsApp Overview */}
              <Show when="signed-out">
                <div className="w-full max-w-xl space-y-3 mb-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Caregiver Signup */}
                    <Link
                      href="/sign-up?role=caregiver"
                      className="group glass-panel rounded-2xl p-4 sm:p-5 border-2 border-secondary/40 hover:border-secondary transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 flex flex-col justify-between bg-gradient-to-br from-white/95 to-surface-container-low/70"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="w-10 h-10 rounded-xl bg-secondary/15 flex items-center justify-center text-secondary group-hover:scale-110 transition-transform">
                            <Shield className="size-5" />
                          </div>
                          <span className="text-[11px] font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">
                            Caregiver Dashboard
                          </span>
                        </div>
                        <h3 className="text-[16px] font-bold text-deep-navy group-hover:text-secondary transition-colors">
                          Start as a Caregiver
                        </h3>
                        <p className="text-[13px] text-on-surface-variant mt-1 leading-snug">
                          Link elders via WhatsApp number, configure daily AI check-ins & monitor critical biomarker alerts.
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-1.5 text-[13px] font-semibold text-secondary">
                        <span>Create Caregiver Account</span>
                        <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </Link>

                    {/* Elder WhatsApp Experience Card */}
                    <a
                      href="#how-it-works"
                      className="group glass-panel rounded-2xl p-4 sm:p-5 border-2 border-emerald-200/80 hover:border-emerald-400 transition-all duration-300 flex flex-col justify-between bg-gradient-to-br from-emerald-50/70 to-white/90"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                            <Phone className="size-5" />
                          </div>
                          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                            For Elders
                          </span>
                        </div>
                        <h3 className="text-[16px] font-bold text-deep-navy">
                          Parents Use WhatsApp Only
                        </h3>
                        <p className="text-[13px] text-on-surface-variant mt-1 leading-snug">
                          They reply YES once on WhatsApp, then send report photos, PDFs, or voice notes in Hindi, Hinglish, or English.
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-1.5 text-[13px] font-semibold text-emerald-800">
                        <span>See 3-step flow</span>
                        <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </a>
                  </div>
                </div>

                {/* Instant Quick Dropzone for Immediate Lab / Rx Testing */}
                <div className="w-full max-w-xl pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div
                    className={`rounded-xl border-2 border-dashed p-3.5 sm:p-4 transition-all duration-200 cursor-pointer flex items-center gap-3.5 ${
                      dragOver
                        ? 'border-electric-blue bg-electric-blue/10 scale-[1.01]'
                        : 'border-outline-variant/50 hover:border-secondary hover:bg-surface-container-low/50'
                    } ${uploading ? 'pointer-events-none opacity-70' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => !uploading && fileInputRef.current?.click()}
                  >
                    <div className="w-10 h-10 rounded-xl bg-electric-blue/15 flex items-center justify-center shrink-0">
                      {uploading ? (
                        <Loader2 className="size-5 text-secondary animate-spin" />
                      ) : (
                        <Upload className="size-5 text-secondary" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-deep-navy truncate">
                        {uploading ? 'AI is reading report… (10s)' : 'Try instant AI lab scanning right now'}
                      </p>
                      <p className="text-[12px] text-on-surface-variant truncate">
                        Drop any blood test or prescription PDF/JPG for a free instant preview
                      </p>
                    </div>
                    <span className="hidden sm:inline-block text-[12px] font-bold text-secondary">
                      Browse
                    </span>
                  </div>
                  {uploadError && (
                    <p className="mt-2 text-[12px] text-destructive">{uploadError}</p>
                  )}
                </div>
              </Show>

              <Show when="signed-in">
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 w-full sm:w-auto mt-2">
                  <Link
                    href="/dashboard"
                    className="btn-primary-gradient text-[15px] sm:text-[16px] px-7 sm:px-9 py-3 sm:py-3.5 rounded-full font-bold flex justify-center items-center gap-2 active:scale-[0.98] transition-transform"
                  >
                    Open Caregiver Dashboard
                    <ArrowRight className="size-5" />
                  </Link>
                </div>
              </Show>
            </div>

            {/* Hero Right Visual: WhatsApp-First Connected Care Simulation (5 Cols) */}
            <div className="relative w-full lg:col-span-5 mt-4 lg:mt-0 z-0">
              <div className="absolute inset-0 bg-gradient-to-tr from-emerald-400/20 via-electric-blue/20 to-secondary/15 rounded-[2.5rem] transform rotate-2 blur-2xl opacity-60"></div>

              <BorderBeam size="md" colorVariant="ocean" strength={0.75} theme="light">
                <div className="relative w-full glass-panel-strong rounded-[2rem] p-5 sm:p-6 border border-white shadow-2xl space-y-4">
                  {/* WhatsApp Connection Beacon */}
                  <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-emerald-500 animate-ping" />
                      <span className="text-[12px] font-bold tracking-wider uppercase text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                        WhatsApp Confirmed
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-deep-navy bg-surface-container px-2.5 py-1 rounded-lg border border-outline-variant/40">
                      <BellRing className="size-3.5 text-secondary" />
                      <span>Daily Check-in • 9:00 AM</span>
                    </div>
                  </div>

                  {/* Connected Elder Card */}
                  <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-surface-container-low border border-white/60">
                    <div className="size-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-900 font-bold text-[16px] border border-emerald-200">
                      MM
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-[15px] font-bold text-deep-navy truncate">Margaret Miller</h4>
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          Mother
                        </span>
                      </div>
                      <p className="text-[12px] text-on-surface-variant flex items-center gap-1.5 mt-0.5">
                        <Activity className="size-3.5 text-emerald-600" />
                        <span>Synced via WhatsApp • 14 mins ago</span>
                      </p>
                    </div>
                  </div>

                  {/* Vitals Matrix */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-white/70 border border-outline-variant/30">
                      <span className="text-[11px] text-on-surface-variant block">Blood Pressure</span>
                      <span className="text-[14px] font-bold text-deep-navy">122/80</span>
                      <span className="text-[10px] text-emerald-700 block font-semibold">Optimal</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/70 border border-outline-variant/30">
                      <span className="text-[11px] text-on-surface-variant block">Fasting Glucose</span>
                      <span className="text-[14px] font-bold text-deep-navy">98 mg/dL</span>
                      <span className="text-[10px] text-emerald-700 block font-semibold">Normal</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/70 border border-outline-variant/30">
                      <span className="text-[11px] text-on-surface-variant block">HbA1c</span>
                      <span className="text-[14px] font-bold text-deep-navy">5.6%</span>
                      <span className="text-[10px] text-secondary block font-semibold">Tracked</span>
                    </div>
                  </div>

                  {/* Proactive AI Check-in + Elder WhatsApp Reply Preview */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
                      <MessageSquare className="size-3.5" />
                      <span>CareDesk AI WhatsApp Check-In</span>
                    </div>

                    <div className="flex justify-start">
                      <div className="glass-panel text-deep-navy text-[12px] px-3.5 py-2.5 rounded-2xl rounded-tl-none max-w-[90%] border border-emerald-200/80 space-y-1">
                        <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                          <Sparkles className="size-3" />
                          <span>CareDesk AI (Texts First at 9:00 AM):</span>
                        </div>
                        <p className="text-on-surface leading-relaxed text-[12px]">
                          Namaste Margaret! Did you take your morning Lisinopril today, and how are you feeling?
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div className="bg-emerald-700 text-white text-[12px] px-3.5 py-2 rounded-2xl rounded-tr-none max-w-[85%] shadow-sm space-y-1">
                        <p>Took my medicine! Attached today&apos;s blood test photo.</p>
                        <span className="block text-[10px] text-emerald-100">
                          Parsed automatically -> Dashboard updated
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </BorderBeam>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="py-12 sm:py-20 px-4 sm:px-6 md:px-16 bg-surface-container-low/60 border-y border-outline-variant/30"
        >
          <div className="max-w-[1440px] mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
              <span className="text-[12px] font-bold uppercase tracking-widest text-secondary block mb-2">
                WhatsApp Consent &amp; Daily Check-Ins
              </span>
              <h2 className="text-[26px] sm:text-[32px] leading-[34px] sm:leading-[42px] font-bold text-deep-navy mb-3">
                Connect in 30 Seconds — No App For Parents
              </h2>
              <p className="text-[15px] sm:text-[17px] text-on-surface-variant">
                Your parent only interacts inside WhatsApp. Consent confirmation takes one tap, and CareDesk AI checks in every day.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {/* Step 1 */}
              <div className="glass-panel organic-radius p-6 sm:p-7 flex flex-col items-start border border-white">
                <div className="size-12 rounded-2xl bg-secondary/15 flex items-center justify-center mb-4 text-secondary font-bold text-lg">
                  1
                </div>
                <h3 className="text-[18px] font-bold text-deep-navy mb-2">Enter Elder&apos;s WhatsApp Number</h3>
                <p className="text-[14px] text-on-surface-variant leading-relaxed">
                  Add your parent&apos;s name, relationship, phone number, and preferred daily AI check-in time in your Caregiver dashboard.
                </p>
              </div>

              {/* Step 2 */}
              <BorderBeam size="md" colorVariant="ocean" strength={0.7} theme="light">
                <div className="glass-panel organic-radius p-6 sm:p-7 flex flex-col items-start border-2 border-emerald-400/50 relative h-full">
                  <div className="size-12 rounded-2xl bg-emerald-100 flex items-center justify-center mb-4 text-emerald-800 font-bold text-lg">
                    2
                  </div>
                  <h3 className="text-[18px] font-bold text-deep-navy mb-2">Elder Replies YES on WhatsApp</h3>
                  <p className="text-[14px] text-on-surface-variant leading-relaxed">
                    CareDesk immediately sends an intro message showing your name and asks if they want to connect. One <strong>YES</strong> activates their profile.
                  </p>
                </div>
              </BorderBeam>

              {/* Step 3 */}
              <div className="glass-panel organic-radius p-6 sm:p-7 flex flex-col items-start border border-white">
                <div className="size-12 rounded-2xl bg-electric-blue/20 flex items-center justify-center mb-4 text-deep-navy font-bold text-lg">
                  3
                </div>
                <h3 className="text-[18px] font-bold text-deep-navy mb-2">Daily Check-ins &amp; Live Sync</h3>
                <p className="text-[14px] text-on-surface-variant leading-relaxed">
                  CareDesk AI messages them first each day, analyzes any photo, PDF, voice note, or symptom reply, and updates your charts and alerts.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* For Caregivers Deep Dive */}
        <section id="for-caregivers" className="py-12 sm:py-20 px-4 sm:px-6 md:px-16 max-w-[1440px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary/10 border border-secondary/20 mb-4">
                <Shield className="size-3.5 text-secondary" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">Caregiver Command Center</span>
              </div>
              <h2 className="text-[26px] sm:text-[34px] leading-[34px] sm:leading-[44px] font-bold text-deep-navy mb-4">
                Complete Visibility From Anywhere
              </h2>
              <p className="text-[15px] sm:text-[16px] text-on-surface-variant leading-relaxed mb-6">
                Whether you live next door or abroad, CareDesk transforms every WhatsApp message from your parents into structured clinical trends.
              </p>

              <div className="space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-secondary/15 flex items-center justify-center text-secondary shrink-0 mt-0.5">
                    <CheckCircle2 className="size-4" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-deep-navy">Lab Photos, PDFs &amp; Voice Notes via WhatsApp</h4>
                    <p className="text-[13px] text-on-surface-variant">Gemini AI extracts lab biomarkers, prescriptions, and spoken symptoms in English, Hindi, or Hinglish automatically.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-electric-blue/20 flex items-center justify-center text-deep-navy shrink-0 mt-0.5">
                    <CheckCircle2 className="size-4" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-deep-navy">Proactive Daily AI Check-ins</h4>
                    <p className="text-[13px] text-on-surface-variant">CareDesk AI texts your elder first at their scheduled time to check medication adherence and how they feel.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-800 shrink-0 mt-0.5">
                    <CheckCircle2 className="size-4" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-deep-navy">Correlated Symptom &amp; Lab Alerts</h4>
                    <p className="text-[13px] text-on-surface-variant">If your elder mentions dizziness or fatigue on WhatsApp and has prior abnormal BP or glucose labs, you get flagged right away.</p>
                  </div>
                </div>
              </div>

              <div className="mt-8">
                <Link
                  href="/sign-up?role=caregiver"
                  className="btn-primary-gradient px-6 py-3 rounded-full text-[14px] font-bold inline-flex items-center gap-2"
                >
                  Create Caregiver Account
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>

            {/* Feature Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-panel organic-radius p-5 space-y-2 border border-white">
                <div className="size-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-800">
                  <Mic className="size-5" />
                </div>
                <h4 className="text-[15px] font-bold text-deep-navy">Voice Note Understanding</h4>
                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  Elders who prefer speaking over typing can send WhatsApp voice notes — transcribed, summarized, and playable in your dashboard.
                </p>
              </div>

              <div className="glass-panel organic-radius p-5 space-y-2 border border-white">
                <div className="size-10 rounded-xl bg-electric-blue/20 flex items-center justify-center text-deep-navy">
                  <FileText className="size-5" />
                </div>
                <h4 className="text-[15px] font-bold text-deep-navy">Plain-Language Summaries</h4>
                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  Dense pathology sheets and handwritten prescriptions become readable timelines with tracked normal/high/low flags.
                </p>
              </div>

              <div className="glass-panel organic-radius p-5 space-y-2 border border-white">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-deep-navy">
                  <Users className="size-5" />
                </div>
                <h4 className="text-[15px] font-bold text-deep-navy">Multi-Elder Profiles</h4>
                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  Monitor both parents or grandparents independently with separate WhatsApp numbers, check-in schedules, and biomarker charts.
                </p>
              </div>

              <div className="glass-panel organic-radius p-5 space-y-2 border border-white">
                <div className="size-10 rounded-xl bg-secondary/15 flex items-center justify-center text-secondary">
                  <Shield className="size-5" />
                </div>
                <h4 className="text-[15px] font-bold text-deep-navy">Consent-First &amp; Private</h4>
                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  Data ingestion activates only after your elder confirms YES on WhatsApp, with isolated storage per family.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="w-full bg-deep-navy text-white px-4 sm:px-6 md:px-16 py-10 sm:py-12 border-t border-white/10">
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-center">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Logo size="md" light />
                <span className="text-[11px] font-bold bg-white/10 text-white px-2 py-0.5 rounded-full uppercase">
                  CareDesk
                </span>
              </div>
              <p className="text-surface-dim/70 text-[13px]">
                WhatsApp-first elder care intelligence and continuous health monitoring for families.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 sm:gap-6 md:justify-end text-[13px] text-surface-dim/70">
              <Link href="/sign-up?role=caregiver" className="hover:text-white transition-colors">Caregiver Sign Up</Link>
              <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
              <Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
              <Link href="/about" className="hover:text-white transition-colors">About Us</Link>
            </div>
          </div>
        </footer>
      </main>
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
