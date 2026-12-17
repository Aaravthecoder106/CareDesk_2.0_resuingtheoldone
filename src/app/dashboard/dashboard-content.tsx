'use client'

import { BorderBeam } from 'border-beam'
import { useLanguage } from '@/lib/i18n/language-context'
import {
  FolderOpen,
  MessageSquare,
  BarChart3,
  Users,
  Sparkles,
  Shield,
  ArrowRight,
  Heart,
  AlertTriangle,
  Mail,
  CheckCircle2,
  MessageCircle,
  Clock,
  BellRing,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import type { CriticalAttentionAlert } from '@/lib/data/messages'
import type { FamilyMemberWithDetails } from '@/lib/data/family'
import type { ElderRecord } from '@/lib/data/elders'

interface DashboardContentProps {
  firstName?: string | null
  hasPatient: boolean
  userRole?: 'caregiver' | 'patient'
  criticalAlerts?: CriticalAttentionAlert[]
  connectedPatients?: FamilyMemberWithDetails[]
  elders?: ElderRecord[]
}

export function DashboardContent({
  firstName,
  hasPatient,
  userRole = 'caregiver',
  criticalAlerts = [],
  connectedPatients = [],
  elders = [],
}: DashboardContentProps) {
  const { t } = useLanguage()
  const isCaregiver = userRole === 'caregiver'

  const acceptedEldersCount = elders.filter((e) => e.consent_status === 'accepted').length
  const pendingEldersCount = elders.filter((e) => e.consent_status === 'pending').length

  // Legacy app-only connected patients not backed by an elders WhatsApp record
  const whatsappElderUserIds = new Set(elders.map((e) => e.elder_id))
  const appOnlyPatients = connectedPatients.filter(
    (p) => !whatsappElderUserIds.has(p.connected_user_id || p.member_id)
  )

  const quickActions = isCaregiver
    ? [
        {
          icon: MessageCircle,
          title: 'Connect Elder (WhatsApp)',
          description: 'Send a WhatsApp YES/NO connection request & schedule daily AI check-ins',
          href: '/dashboard/family',
          color: 'text-emerald-700',
          bg: 'bg-emerald-50',
          badge: `${acceptedEldersCount} Active`,
        },
        {
          icon: FolderOpen,
          title: 'Reports & Voice Notes',
          description: 'Browse WhatsApp lab photos, PDFs, voice recordings & clinical summaries',
          href: '/dashboard/reports',
          color: 'text-secondary',
          bg: 'bg-secondary/10',
          badge: 'Auto-Synced',
        },
        {
          icon: Mail,
          title: 'WhatsApp Feed & Alerts',
          description: 'Review critical AI attention alerts, consent replies & daily check-in logs',
          href: '/dashboard/messages',
          color: 'text-rose-600',
          bg: 'bg-rose-50',
          badge: `${criticalAlerts.length} Alerts`,
        },
        {
          icon: BarChart3,
          title: 'Patient Medical Stats',
          description: 'Monitor vital trends, blood glucose, BP, and clinical biomarkers',
          href: '/dashboard/analytics',
          color: 'text-primary',
          bg: 'bg-primary/10',
          badge: 'Live Trends',
        },
      ]
    : [
        {
          icon: Heart,
          title: 'Connect Caregiver',
          description: 'Connect your caregiver',
          href: '/dashboard/family',
          color: 'text-secondary',
          bg: 'bg-secondary/10',
          badge: '1 Caregiver',
        },
        {
          icon: Mail,
          title: 'Care Messages',
          description: 'Review critical AI attention alerts and direct care messages',
          href: '/dashboard/messages',
          color: 'text-rose-600',
          bg: 'bg-rose-50',
          badge: `${criticalAlerts.length} Alerts`,
        },
        {
          icon: MessageSquare,
          title: 'AI Health Consult',
          description: 'Ask AI questions about your lab tests and prescriptions',
          href: '/dashboard/chat',
          color: 'text-electric-blue',
          bg: 'bg-electric-blue/10',
          badge: 'Grounded AI',
        },
        {
          icon: BarChart3,
          title: 'Medical Biomarkers',
          description: 'Track glucose, BP, cholesterol, and condition trends',
          href: '/dashboard/analytics',
          color: 'text-primary',
          bg: 'bg-primary/10',
          badge: 'Live Trends',
        },
        {
          icon: FolderOpen,
          title: 'Report Library',
          description: 'Upload and review verified lab panels & prescriptions',
          href: '/dashboard/reports',
          color: 'text-secondary',
          bg: 'bg-secondary/10',
          badge: 'Auto-Analyzed',
        },
      ]

  return (
    <div className="p-4 sm:p-5 md:p-8 max-w-[1400px]">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold bg-primary text-white tracking-wide uppercase">
              {isCaregiver ? 'Caregiver Command Hub' : 'Patient Health Profile'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              <span className="size-1.5 rounded-full bg-emerald-600 animate-pulse" />
              WhatsApp-First Live
            </span>
          </div>
          <h1 className="text-[24px] sm:text-[26px] font-bold text-deep-navy">
            {t('dashboard.welcome')}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-on-surface-variant">
            {isCaregiver
              ? 'Monitor connected elders via WhatsApp, track daily AI check-ins, and review extracted reports & critical alerts.'
              : 'Your health records and vital biomarker trends. Connected with your caregiver for continuous care.'}
          </p>
        </div>

        <Link
          href="/dashboard/family"
          className="btn-primary-gradient px-4 py-2.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 self-start sm:self-auto shadow-sm"
        >
          <MessageCircle className="size-4" />
          <span>{isCaregiver ? 'Connect Elder (WhatsApp)' : 'Manage Caregiver'}</span>
        </Link>
      </div>

      {/* CRITICAL MESSAGE BOX IN CAREGIVER */}
      {isCaregiver && (
        <div className="mb-8">
          <div className="rounded-2xl border border-rose-200/90 bg-gradient-to-r from-rose-50/70 via-white to-amber-50/40 p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <AlertTriangle className="size-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[17px] font-bold text-deep-navy">Critical AI Attention Alerts</h2>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                      Caregiver Attention Box
                    </span>
                  </div>
                  <p className="text-[12px] sm:text-[13px] text-on-surface-variant">
                    Automated alerts triggered when WhatsApp symptoms correlate with abnormal biomarkers or critical lab panels.
                  </p>
                </div>
              </div>

              <Link
                href="/dashboard/messages"
                className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-[12px] font-bold inline-flex items-center gap-1.5 shadow-2xs"
              >
                <span>Open WhatsApp Feed</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {criticalAlerts.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 flex items-center gap-3">
                <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
                <div className="text-[13px] text-emerald-900">
                  <strong>Normal status:</strong> All connected elder biomarkers are within expected limits. AI real-time monitoring is active.
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {criticalAlerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-rose-200 bg-white p-3.5 shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                          {alert.severity === 'critical' ? 'Critical' : 'Attention'}
                        </span>
                        <span className="text-[11px] font-semibold text-deep-navy">
                          Elder: {alert.patientName}
                        </span>
                      </div>
                      <h4 className="text-[13px] font-bold text-deep-navy line-clamp-1 mb-1">
                        {alert.title}
                      </h4>
                      <p className="text-[12px] text-on-surface-variant line-clamp-2 mb-2 leading-relaxed">
                        {alert.message}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-[11px]">
                      {alert.testName ? (
                        <span className="font-mono text-rose-600 font-bold">
                          {alert.testName}: {alert.value ?? ''} {alert.unit ?? ''}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant">AI Alert</span>
                      )}
                      <Link
                        href={`/dashboard/chat?patient=${alert.patientId}`}
                        className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>Ask AI</span>
                        <ArrowRight className="size-3" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Featured WhatsApp Onboarding / Daily Check-In Banner */}
      <div className="mb-8">
        <BorderBeam size="md" colorVariant="ocean" strength={0.7} theme="light">
          <div className="glass-panel-strong rounded-2xl p-5 sm:p-6 border border-emerald-400/30 bg-gradient-to-r from-emerald-50/70 via-white/85 to-electric-blue/10 shadow-sm relative overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-[12px] uppercase tracking-wider">
                  <Sparkles className="size-4" />
                  <span>WhatsApp Consent Pairing &amp; Proactive AI Check-Ins</span>
                </div>
                <h2 className="text-[17px] sm:text-[19px] font-bold text-deep-navy">
                  {elders.length === 0
                    ? 'Add Your First Elder Using Only Their WhatsApp Number'
                    : `${acceptedEldersCount} Confirmed on WhatsApp · ${pendingEldersCount} Pending Reply`}
                </h2>
                <p className="text-[13px] sm:text-[14px] text-on-surface-variant leading-relaxed">
                  {elders.length === 0
                    ? 'Enter your elder’s name and WhatsApp number. CareDesk sends them a warm intro asking them to reply YES — once confirmed, AI checks in daily and parses every lab photo, PDF, or voice note they send.'
                    : 'Connected elders receive daily proactive CareDesk AI check-ins on WhatsApp. Every reply, prescription photo, or voice note syncs straight to your charts.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/dashboard/family"
                  className="bg-primary text-white hover:bg-primary/90 px-4 py-2.5 rounded-xl text-[13px] font-bold transition-all inline-flex items-center gap-2 shadow-sm"
                >
                  <MessageCircle className="size-4" />
                  <span>{isCaregiver ? 'Add / Manage Elders' : 'Connect Caregiver'}</span>
                </Link>
                {isCaregiver && (
                  <Link
                    href="/dashboard/messages"
                    className="bg-white/90 hover:bg-white text-deep-navy border border-outline-variant/60 px-4 py-2.5 rounded-xl text-[13px] font-bold transition-all inline-flex items-center gap-2"
                  >
                    <BellRing className="size-4 text-emerald-700" />
                    <span>WhatsApp Feed</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </BorderBeam>
      </div>

      {/* Connected Elders & Patients Monitoring (Caregivers Only) */}
      {isCaregiver && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-secondary" />
              <h2 className="text-[18px] font-bold text-deep-navy">Elders &amp; WhatsApp Status</h2>
            </div>
            <Link href="/dashboard/family" className="text-[12px] font-bold text-primary hover:underline flex items-center gap-1">
              <span>Manage Elders ({elders.length + appOnlyPatients.length})</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {elders.length === 0 && appOnlyPatients.length === 0 ? (
            <div className="glass-panel organic-radius p-6 border border-white flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                  <MessageCircle className="size-5" />
                </div>
                <div>
                  <h4 className="text-[14px] font-bold text-deep-navy">No Elders Linked Yet</h4>
                  <p className="text-[12px] text-on-surface-variant">
                    Add your elder&apos;s WhatsApp phone number to send them a YES/NO connection request and start health monitoring.
                  </p>
                </div>
              </div>
              <Link href="/dashboard/family" className="btn-primary-gradient px-4 py-2 rounded-xl text-[12px] font-bold shrink-0">
                Add Elder via WhatsApp
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {elders.map((elder) => {
                const isAccepted = elder.consent_status === 'accepted'
                const isDeclined = elder.consent_status === 'declined'
                const initials =
                  elder.name
                    .split(' ')
                    .map((p) => p[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('')
                    .toUpperCase() || 'EL'

                return (
                  <div
                    key={elder.id}
                    className="glass-panel-strong rounded-2xl p-5 border border-white shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="size-10 rounded-full bg-emerald-100 flex items-center justify-center font-bold text-emerald-900 text-xs border border-emerald-200">
                            {initials}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-[14px] font-bold text-deep-navy">{elder.name}</h4>
                              {elder.relationship && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                                  {elder.relationship}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-on-surface-variant">+{elder.phone_number}</p>
                          </div>
                        </div>

                        {isAccepted ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="size-3" />
                            Connected
                          </span>
                        ) : isDeclined ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                            <XCircle className="size-3" />
                            Declined
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            <Clock className="size-3" />
                            Pending YES/NO
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant mt-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant/30">
                          <BellRing className="size-3 text-secondary" />
                          {elder.daily_checkin_enabled
                            ? `Daily Check-in: ${elder.daily_checkin_time}`
                            : 'Daily Check-in Paused'}
                        </span>
                      </div>

                      {!isAccepted && (
                        <p className="mt-2.5 text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                          {isDeclined
                            ? 'Elder declined the WhatsApp invite. Open Elders page to resend.'
                            : 'Waiting for elder to reply YES on WhatsApp before reports sync.'}
                        </p>
                      )}
                    </div>

                    {isAccepted ? (
                      <div className="pt-3 border-t border-outline-variant/20 grid grid-cols-2 gap-2 text-[12px]">
                        <Link
                          href={`/dashboard/chat?patient=${elder.elder_id}`}
                          className="px-2.5 py-1.5 rounded-lg bg-primary text-white font-semibold text-center hover:bg-primary/90 flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <Sparkles className="size-3.5" />
                          <span>Ask AI</span>
                        </Link>
                        <Link
                          href={`/dashboard/analytics?view=${elder.elder_id}`}
                          className="px-2.5 py-1.5 rounded-lg bg-secondary/10 text-secondary font-semibold text-center hover:bg-secondary/20 flex items-center justify-center gap-1.5"
                        >
                          <BarChart3 className="size-3.5" />
                          <span>Stats</span>
                        </Link>
                        <Link
                          href={`/dashboard/reports?patientId=${elder.elder_id}`}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container text-deep-navy font-semibold text-center hover:bg-surface-container-high flex items-center justify-center gap-1.5"
                        >
                          <FolderOpen className="size-3.5" />
                          <span>Reports</span>
                        </Link>
                        <Link
                          href="/dashboard/messages"
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 font-semibold text-center hover:bg-emerald-100 flex items-center justify-center gap-1.5 border border-emerald-200/70"
                        >
                          <MessageCircle className="size-3.5" />
                          <span>WhatsApp Feed</span>
                        </Link>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-outline-variant/20">
                        <Link
                          href="/dashboard/family"
                          className="w-full px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-deep-navy font-semibold text-[12px] flex items-center justify-center gap-1.5"
                        >
                          <span>Manage Request &amp; Resend</span>
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                )
              })}

              {appOnlyPatients.map((patient) => {
                const displayName = patient.display_name || 'Connected Patient'
                const patientId = patient.connected_user_id || patient.member_id

                return (
                  <div key={patient.id} className="glass-panel-strong rounded-2xl p-5 border border-white shadow-sm flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="size-9 rounded-full bg-secondary/15 flex items-center justify-center font-bold text-secondary text-xs border border-secondary/20">
                            PT
                          </div>
                          <div>
                            <h4 className="text-[14px] font-bold text-deep-navy">{displayName}</h4>
                            <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              App Connected
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant/20 grid grid-cols-2 gap-2 text-[12px]">
                      <Link
                        href={`/dashboard/chat?patient=${patientId}`}
                        className="px-2.5 py-1.5 rounded-lg bg-primary text-white font-semibold text-center hover:bg-primary/90 flex items-center justify-center gap-1.5 shadow-2xs"
                      >
                        <Sparkles className="size-3.5" />
                        <span>Ask AI</span>
                      </Link>
                      <Link
                        href={`/dashboard/analytics?view=${patientId}`}
                        className="px-2.5 py-1.5 rounded-lg bg-secondary/10 text-secondary font-semibold text-center hover:bg-secondary/20 flex items-center justify-center gap-1.5"
                      >
                        <BarChart3 className="size-3.5" />
                        <span>Stats</span>
                      </Link>
                      <Link
                        href={`/dashboard/reports?patientId=${patientId}`}
                        className="px-2.5 py-1.5 rounded-lg bg-surface-container text-deep-navy font-semibold text-center hover:bg-surface-container-high flex items-center justify-center gap-1.5"
                      >
                        <FolderOpen className="size-3.5" />
                        <span>Reports</span>
                      </Link>
                      <Link
                        href="/dashboard/messages"
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold text-center hover:bg-rose-100 flex items-center justify-center gap-1.5 border border-rose-200/60"
                      >
                        <Mail className="size-3.5" />
                        <span>Messages</span>
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick Actions Grid */}
      <div className={`grid gap-4 sm:grid-cols-2 ${isCaregiver ? 'lg:grid-cols-4' : 'lg:grid-cols-5'}`}>
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href} className="block group">
            <div className="glass-panel organic-radius p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-[0.98] active:ring-2 active:ring-secondary/40 cursor-pointer h-full select-none group-hover:border-secondary/30 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-12 h-12 rounded-2xl ${action.bg} flex items-center justify-center transition-transform duration-200 group-hover:scale-110`}>
                    <action.icon className={`size-6 ${action.color}`} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">
                    {action.badge}
                  </span>
                </div>
                <h3 className="text-[15px] font-bold text-deep-navy mb-1.5">{action.title}</h3>
                <p className="text-[12px] text-on-surface-variant leading-[19px]">
                  {action.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center gap-1 text-[12px] font-semibold text-secondary group-hover:translate-x-1 transition-transform">
                <span>Access</span>
                <ArrowRight className="size-3.5" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Profile Setup Notice */}
      {!hasPatient && (
        <div className="mt-6 glass-panel organic-radius p-5 border border-electric-blue/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-electric-blue/10 flex items-center justify-center shrink-0">
              <Sparkles className="size-5 text-electric-blue" />
            </div>
            <p className="text-[14px] text-on-surface">
              {t('dashboard.profileSetup')}
            </p>
          </div>
        </div>
      )}

      {/* Security Compliance Badge */}
      <div className="mt-8 glass-panel rounded-2xl p-5 flex items-center gap-4 border border-white">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
          <Shield className="size-6 text-primary" />
        </div>
        <div>
          <h3 className="text-[15px] font-bold text-deep-navy">Consent-First &amp; Private</h3>
          <p className="text-[13px] text-on-surface-variant">
            Every elder confirms their WhatsApp connection with YES before health tracking activates. Row-level encryption keeps records strictly within your family circle.
          </p>
        </div>
      </div>
    </div>
  )
}
