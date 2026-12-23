'use client'

import { useLanguage } from '@/lib/i18n/language-context'
import {
  FolderOpen,
  MessageSquare,
  BarChart3,
  Users,
  Sparkles,
  Shield,
  Ticket,
  ArrowRight,
  Heart,
  AlertTriangle,
  Mail,
  CheckCircle2,
} from 'lucide-react'
import Link from 'next/link'
import type { CriticalAttentionAlert } from '@/lib/data/messages'
import type { FamilyMemberWithDetails } from '@/lib/data/family'

interface DashboardContentProps {
  firstName?: string | null
  hasPatient: boolean
  userRole?: 'caregiver' | 'patient'
  criticalAlerts?: CriticalAttentionAlert[]
  connectedPatients?: FamilyMemberWithDetails[]
}

export function DashboardContent({
  firstName,
  hasPatient,
  userRole = 'caregiver',
  criticalAlerts = [],
  connectedPatients = [],
}: DashboardContentProps) {
  const { t } = useLanguage()
  const isCaregiver = userRole === 'caregiver'

  const quickActions = isCaregiver
    ? [
        {
          icon: Users,
          title: 'Connect Patients',
          description: 'Connect your patients you want to care via instant Care Code',
          href: '/dashboard/family',
          color: 'text-secondary',
          bg: 'bg-secondary/10',
          badge: 'Multi-Patient',
        },
        {
          icon: Mail,
          title: 'Care Messages',
          description: 'Review critical AI attention alerts and direct patient care messages',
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
          description: 'Connect your caregiver via instant Care Code',
          href: '/dashboard/family',
          color: 'text-secondary',
          bg: 'bg-secondary/10',
          badge: 'Care Code',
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
    <div className="p-4 sm:p-6 md:p-10 max-w-[1320px] mx-auto">
      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold bg-[#0F172A] text-[#FAF8F4] tracking-[0.1em] uppercase">
              {isCaregiver ? 'Caregiver Hub' : 'Patient Profile'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Connected &amp; Synced
            </span>
          </div>
          <h1 className="font-serif text-[clamp(2.1rem,3.6vw,3rem)] leading-[1.06] tracking-[-0.025em] text-[#0F172A]">
            {t('dashboard.welcome')}{firstName ? <>, <span className="italic text-[#0F766E]">{firstName}</span></> : ''}
          </h1>
          <p className="mt-2 text-[14px] sm:text-[15px] text-[#475569] max-w-2xl leading-relaxed">
            {isCaregiver
              ? 'Your connected care command center. Review live vitals, shared medical records, and grounded AI alerts.'
              : 'Your health records and vital trends — quietly synced with your caregiver.'}
          </p>
        </div>

        <Link
          href="/dashboard/family"
          className="inline-flex items-center gap-2 rounded-full bg-[#0F172A] text-[#FAF8F4] hover:bg-[#1E293B] px-5 py-2.5 text-[13px] font-semibold self-start sm:self-auto shadow-sm transition-all"
        >
          <Ticket className="size-4 text-[#5EEAD4]" />
          <span>Care Code Pairing</span>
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
                    When AI identifies abnormal labs or conditions requiring clinical attention, automated alerts are sent here.
                  </p>
                </div>
              </div>

              <Link
                href="/dashboard/messages"
                className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-[12px] font-bold inline-flex items-center gap-1.5 shadow-2xs"
              >
                <span>Open All Messages</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {criticalAlerts.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 flex items-center gap-3">
                <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
                <div className="text-[13px] text-emerald-900">
                  <strong>Normal status:</strong> All connected patient biomarkers are within expected limits. AI real-time monitoring is active.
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
                          Patient: {alert.patientName}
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

      {/* Featured Pairing Banner */}
      <div className="mb-8">
        <div className="rounded-3xl p-6 sm:p-7 border border-[#0F172A]/[0.08] bg-gradient-to-br from-[#EEF4F2] via-white to-[#F7F4ED] shadow-[0_10px_30px_rgba(15,23,42,0.04)] relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2 text-[#0F766E] font-bold text-[11px] uppercase tracking-[0.12em]">
                <Sparkles className="size-3.5" />
                <span>10-Second Care Code Pairing</span>
              </div>
              <h2 className="font-serif text-[26px] sm:text-[30px] leading-[1.12] text-[#0F172A]">
                Keep caregivers &amp; patients in complete sync.
              </h2>
              <p className="text-[13.5px] sm:text-[14.5px] text-[#475569] leading-relaxed">
                Generate a human-friendly Care Code (like <code className="font-mono font-semibold text-[#0F172A] bg-white px-1.5 py-0.5 rounded border border-[#0F172A]/10">CARE-782</code>) to connect in seconds and unlock shared lab panels, alerts, and grounded AI consults.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/dashboard/family"
                className="bg-[#0F172A] text-[#FAF8F4] hover:bg-[#1E293B] px-5 py-2.5 rounded-full text-[13px] font-semibold transition-all inline-flex items-center gap-2 shadow-sm"
              >
                <Users className="size-4 text-[#5EEAD4]" />
                <span>{isCaregiver ? 'Connect Patients' : 'Connect Caregiver'}</span>
              </Link>
              {!isCaregiver && (
                <Link
                  href="/dashboard/chat"
                  className="bg-white hover:bg-[#FAF8F4] text-[#0F172A] border border-[#0F172A]/[0.12] px-5 py-2.5 rounded-full text-[13px] font-semibold transition-all inline-flex items-center gap-2"
                >
                  <MessageSquare className="size-4 text-[#0F766E]" />
                  <span>Ask AI Consult</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Connected Patients Health Monitoring (Caregivers Only) */}
      {isCaregiver && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-secondary" />
              <h2 className="text-[18px] font-bold text-deep-navy">Connected Patients Health Monitoring</h2>
            </div>
            <Link href="/dashboard/family" className="text-[12px] font-bold text-primary hover:underline flex items-center gap-1">
              <span>Manage Patients ({connectedPatients.length})</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {connectedPatients.length === 0 ? (
            <div className="glass-panel organic-radius p-6 border border-white flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-full bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                  <Users className="size-5" />
                </div>
                <div>
                  <h4 className="text-[14px] font-bold text-deep-navy">No Connected Patients Yet</h4>
                  <p className="text-[12px] text-on-surface-variant">
                    Connect your patients you want to care for to monitor their medical stats, review reports, and consult AI.
                  </p>
                </div>
              </div>
              <Link href="/dashboard/family" className="btn-primary-gradient px-4 py-2 rounded-xl text-[12px] font-bold shrink-0">
                Connect Patient Now
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {connectedPatients.map((patient) => {
                const displayName = patient.display_name || 'Connected Patient'
                const patientId = patient.connected_user_id || patient.member_id
                const initials =
                  displayName
                    .split(' ')
                    .map((p) => p[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('')
                    .toUpperCase() || 'PT'

                return (
                  <div key={patient.id} className="rounded-2xl bg-white p-5 border border-[#0F172A]/[0.08] shadow-[0_8px_24px_rgba(15,23,42,0.03)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="size-10 rounded-xl bg-[#0F172A] flex items-center justify-center font-serif text-[16px] text-[#FAF8F4]">
                            {initials}
                          </div>
                          <div>
                            <h4 className="text-[14.5px] font-semibold text-[#0F172A]">{displayName}</h4>
                            <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active Monitoring
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#0F172A]/[0.06] grid grid-cols-2 gap-2 text-[12px]">
                      <Link
                        href={`/dashboard/chat?patient=${patientId}`}
                        className="px-2.5 py-2 rounded-xl bg-[#0F172A] text-[#FAF8F4] font-semibold text-center hover:bg-[#1E293B] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Sparkles className="size-3.5 text-[#5EEAD4]" />
                        <span>Ask AI</span>
                      </Link>

                      <Link
                        href={`/dashboard/analytics?view=${patientId}`}
                        className="px-2.5 py-2 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-semibold text-center hover:bg-[#0F766E]/15 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <BarChart3 className="size-3.5" />
                        <span>Medical Stats</span>
                      </Link>

                      <Link
                        href={`/dashboard/reports?patientId=${patientId}`}
                        className="px-2.5 py-2 rounded-xl bg-[#F4F0E8] text-[#0F172A] font-semibold text-center hover:bg-[#EDE7DC] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <FolderOpen className="size-3.5 text-[#475569]" />
                        <span>Reports</span>
                      </Link>

                      <Link
                        href="/dashboard/messages"
                        className="px-2.5 py-2 rounded-xl bg-rose-50 text-rose-700 font-semibold text-center hover:bg-rose-100 flex items-center justify-center gap-1.5 border border-rose-200/70 transition-colors"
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
      <div className={`grid gap-4 sm:grid-cols-2 ${isCaregiver ? 'lg:grid-cols-3' : 'lg:grid-cols-5'}`}>
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href} className="block group">
            <div className="rounded-2xl bg-white border border-[#0F172A]/[0.08] p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-[0_14px_30px_rgba(15,23,42,0.06)] active:scale-[0.99] cursor-pointer h-full select-none flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-11 h-11 rounded-xl ${action.bg} flex items-center justify-center transition-transform duration-200 group-hover:scale-105`}>
                    <action.icon className={`size-5 ${action.color}`} />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] bg-[#0F766E]/[0.08] px-2.5 py-0.5 rounded-full">
                    {action.badge}
                  </span>
                </div>
                <h3 className="text-[15px] font-semibold text-[#0F172A] mb-1.5">{action.title}</h3>
                <p className="text-[12.5px] text-[#64748B] leading-[1.5]">
                  {action.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#0F172A]/[0.06] flex items-center gap-1 text-[12px] font-semibold text-[#0F766E] group-hover:translate-x-0.5 transition-transform">
                <span>Open</span>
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
          <h3 className="text-[15px] font-bold text-deep-navy">Private, Secure & Protected</h3>
          <p className="text-[13px] text-on-surface-variant">
            Row-level encryption protects all patient health files and caregiver communications. Data is only accessible to authorized connected caregivers and patients.
          </p>
        </div>
      </div>
    </div>
  )
}
