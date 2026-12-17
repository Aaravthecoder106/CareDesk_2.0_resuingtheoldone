'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import { BorderBeam } from 'border-beam'
import { useUser } from '@/components/auth-context'
import { Button } from '@/components/ui/button'
import {
  Users,
  Check,
  X,
  Trash2,
  Loader2,
  Mail,
  Bell,
  Copy,
  Ticket,
  MessageCircle,
  Share2,
  Shield,
  Heart,
  BarChart3,
  MessageSquare,
  FileText,
  Info,
  Phone,
  Clock,
  CheckCircle2,
  XCircle,
  BellRing,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react'
import { AiOrb } from '@/components/ai-orb'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

interface FamilyMember {
  id: string
  owner_id: string
  member_id: string
  relation: string | null
  status: string
  created_at: string
  display_name?: string
  member_email?: string
  connected_user_id?: string
}

interface LinkedElder {
  id: string
  elder_id: string
  caregiver_id: string
  name: string
  phone_number: string
  relationship?: string | null
  consent_status: 'pending' | 'accepted' | 'declined'
  consent_requested_at?: string
  consent_responded_at?: string | null
  consent_error?: string | null
  daily_checkin_enabled: boolean
  daily_checkin_time: string
  timezone: string
  last_checkin_sent_at?: string | null
  last_inbound_at?: string | null
  created_at: string
}

interface Invite {
  id: string
  email: string
  relation: string | null
  token: string
  status: string
  created_at: string
}

interface Notification {
  id: string
  type: string
  title: string
  body: string | null
  read_at: string | null
  created_at: string
}

function FamilyContent() {
  const { user } = useUser()
  const searchParams = useSearchParams()
  const initialCode = searchParams.get('code') || ''

  const [members, setMembers] = useState<FamilyMember[]>([])
  const [elders, setElders] = useState<LinkedElder[]>([])
  const [activeProvider, setActiveProvider] = useState<string>('none')
  const [invites, setInvites] = useState<Invite[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [showLegacyCareCode, setShowLegacyCareCode] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRelation, setInviteRelation] = useState('')
  const [inviting, setInviting] = useState(false)
  const [message, setMessage] = useState('')
  const [acceptCode, setAcceptCode] = useState(initialCode)
  const [accepting, setAccepting] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [activeCareCode, setActiveCareCode] = useState<string | null>(null)

  const [elderName, setElderName] = useState('')
  const [elderPhone, setElderPhone] = useState('')
  const [elderRelation, setElderRelation] = useState('')
  const [checkinEnabled, setCheckinEnabled] = useState(true)
  const [checkinTime, setCheckinTime] = useState('09:00')
  const [linkingElder, setLinkingElder] = useState(false)

  const [busyElderId, setBusyElderId] = useState<string | null>(null)
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, { enabled: boolean; time: string }>>({})

  const isCaregiver =
    user?.role === 'caregiver' ||
    user?.user_metadata?.elder_care_role === 'caregiver' ||
    user?.role !== 'patient'

  const fetchData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    try {
      const [membersRes, invitesRes, notifRes, eldersRes] = await Promise.all([
        fetch('/api/family/members'),
        fetch('/api/family/invites'),
        fetch('/api/notifications'),
        fetch('/api/elders'),
      ])
      const membersData = await membersRes.json()
      const invitesData = await invitesRes.json()
      const notifData = await notifRes.json()
      const eldersData = eldersRes.ok ? await eldersRes.json() : { elders: [], activeProvider: 'none' }

      const loadedElders = (eldersData.elders || []) as LinkedElder[]
      setMembers(membersData.members || [])
      setInvites(invitesData.invites || [])
      setNotifications((notifData.notifications || []).filter((n: Notification) => !n.read_at))
      setElders(loadedElders)
      setActiveProvider(eldersData.activeProvider || 'none')

      const nextDrafts: Record<string, { enabled: boolean; time: string }> = {}
      for (const el of loadedElders) {
        nextDrafts[el.id] = {
          enabled: el.daily_checkin_enabled ?? true,
          time: el.daily_checkin_time || '09:00',
        }
      }
      setScheduleDrafts(nextDrafts)
    } catch {
      console.error('Failed to fetch connection data')
    }
    if (showSpinner) setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (initialCode && !acceptCode) {
      setAcceptCode(initialCode)
      setShowLegacyCareCode(true)
    }
  }, [initialCode, acceptCode])

  const acceptedMembers = members.filter((m) => m.status === 'accepted')
  const whatsappElderIds = new Set(elders.map((e) => e.elder_id))
  const appOnlyAccepted = acceptedMembers.filter(
    (m) => !whatsappElderIds.has(m.connected_user_id || (m.owner_id === user?.id ? m.member_id : m.owner_id))
  )
  const patientAlreadyHasCaregiver = !isCaregiver && acceptedMembers.length >= 1

  async function handleLinkWhatsAppElder(e: React.FormEvent) {
    e.preventDefault()
    if (!elderName.trim() || !elderPhone.trim()) return

    setLinkingElder(true)
    setMessage('')
    try {
      const res = await fetch('/api/elders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: elderName.trim(),
          phoneNumber: elderPhone.trim(),
          relation: elderRelation.trim() || 'Parent / Elder',
          dailyCheckinEnabled: checkinEnabled,
          dailyCheckinTime: checkinTime,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        }),
      })
      const data = await res.json()
      if (data.ok) {
        if (data.elder?.consent_status === 'accepted') {
          setMessage(`${elderName.trim()} (+${data.elder.phone_number}) is active and synced on WhatsApp.`)
        } else if (data.consentInvite?.ok) {
          setMessage(
            `WhatsApp YES/NO consent prompt sent to ${elderName.trim()} (+${data.elder.phone_number}). Once they reply YES on WhatsApp, report tracking and daily AI check-ins will activate.`
          )
        } else {
          setMessage(
            `${elderName.trim()} added as Pending Confirmation, but outbound WhatsApp delivery returned: ${data.consentInvite?.error || 'Gateway requires activation/template'}. See warning on their card below.`
          )
        }
        setElderName('')
        setElderPhone('')
        setElderRelation('')
        fetchData(false)
      } else {
        setMessage(data.error || 'Failed to link elder WhatsApp number')
      }
    } catch {
      setMessage('Failed to link elder WhatsApp number')
    }
    setLinkingElder(false)
  }

  async function handleResendConsent(elderId: string) {
    setBusyElderId(elderId)
    setMessage('')
    try {
      const res = await fetch('/api/elders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: elderId, action: 'resend_consent' }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage(
          data.consentInvite?.ok
            ? 'WhatsApp connection prompt re-sent! Waiting for elder to reply YES.'
            : `Re-send attempted, gateway reported: ${data.consentInvite?.error || 'Unavailable'}`
        )
        fetchData(false)
      } else {
        setMessage(data.error || 'Failed to resend WhatsApp prompt')
      }
    } catch {
      setMessage('Failed to resend WhatsApp prompt')
    }
    setBusyElderId(null)
  }

  async function handleSaveSchedule(elderId: string) {
    const draft = scheduleDrafts[elderId]
    if (!draft) return
    setBusyElderId(elderId)
    setMessage('')
    try {
      const res = await fetch('/api/elders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: elderId,
          action: 'update_settings',
          dailyCheckinEnabled: draft.enabled,
          dailyCheckinTime: draft.time,
        }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage('Daily AI check-in schedule updated.')
        fetchData(false)
      } else {
        setMessage(data.error || 'Failed to update schedule')
      }
    } catch {
      setMessage('Failed to update schedule')
    }
    setBusyElderId(null)
  }

  async function handleSendCheckinNow(elderId: string) {
    setBusyElderId(elderId)
    setMessage('')
    try {
      const res = await fetch('/api/cron/daily-checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elderRecordId: elderId }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage(`CareDesk AI sent a proactive WhatsApp check-in: "${data.outcome?.messageText || 'Sent!'}"`)
        fetchData(false)
      } else {
        setMessage(data.error || data.outcome?.error || 'Failed to send check-in')
      }
    } catch {
      setMessage('Failed to trigger check-in')
    }
    setBusyElderId(null)
  }

  async function handleRemoveElder(elderRecordId: string, name: string) {
    if (!confirm(`Disconnect ${name} from CareDesk WhatsApp monitoring?`)) return
    setBusyElderId(elderRecordId)
    try {
      await fetch(`/api/elders?id=${elderRecordId}`, { method: 'DELETE' })
      fetchData(false)
    } catch {
      setMessage('Failed to unlink elder')
    }
    setBusyElderId(null)
  }

  async function handleGenerateQuickCareCode() {
    if (patientAlreadyHasCaregiver) {
      setMessage('Patients can only connect to 1 caregiver.')
      return
    }
    setInviting(true)
    setMessage('')
    try {
      const res = await fetch('/api/family/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '',
          relation: inviteRelation || (isCaregiver ? 'Patient' : 'Caregiver'),
        }),
      })
      const data = await res.json()
      if (data.ok && data.token) {
        setActiveCareCode(data.token)
        setMessage(`Care Code generated: ${data.token}`)
        fetchData(false)
      } else {
        setMessage(data.error || 'Failed to generate Care Code')
      }
    } catch {
      setMessage('Failed to generate Care Code')
    }
    setInviting(false)
  }

  async function handleInviteWithEmail() {
    setInviting(true)
    setMessage('')
    try {
      const sentTo = inviteEmail.trim()
      const res = await fetch('/api/family/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: sentTo || undefined,
          relation: inviteRelation || (isCaregiver ? 'Patient' : 'Caregiver'),
        }),
      })
      const data = await res.json()
      if (data.ok) {
        setInviteEmail('')
        setShowInviteModal(false)
        if (data.token) setActiveCareCode(data.token)
        setMessage(data.emailSent ? `Invitation sent to ${sentTo}.` : `Care Code generated: ${data.token}.`)
        fetchData(false)
      } else {
        setMessage(data.error || 'Invitation failed')
      }
    } catch {
      setMessage('Invitation failed')
    }
    setInviting(false)
  }

  async function handleAcceptCode() {
    if (!acceptCode.trim()) return
    setAccepting(true)
    setMessage('')
    try {
      const res = await fetch('/api/family/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: acceptCode.trim().toUpperCase() }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage('Connected successfully via Care Code!')
        setAcceptCode('')
        fetchData(false)
      } else {
        setMessage(data.error || 'Failed to connect with code')
      }
    } catch {
      setMessage('Failed to connect with code')
    }
    setAccepting(false)
  }

  async function handleRemoveAppMember(memberId: string) {
    if (!confirm('Disconnect this web account?')) return
    try {
      await fetch(`/api/family/member?id=${memberId}`, { method: 'DELETE' })
      fetchData(false)
    } catch {
      console.error('Failed to remove connection')
    }
  }

  async function handleMarkRead(id: string) {
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      setNotifications((prev) => prev.filter((n) => n.id !== id))
    } catch {
      console.error('Failed to mark read')
    }
  }

  function handleCopyText(text: string, id: string) {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2500)
  }

  function handleShareWhatsApp(code: string) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://caredesk.app'
    const link = `${origin}/dashboard/family?code=${encodeURIComponent(code)}`
    const text = `Connect on CareDesk using Care Code *${code}*:\n\n${link}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }

  function handleShareSMS(code: string) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://caredesk.app'
    const link = `${origin}/dashboard/family?code=${encodeURIComponent(code)}`
    window.open(`sms:?body=${encodeURIComponent(`Connect on CareDesk: ${code} ${link}`)}`, '_blank')
  }

  return (
    <div className="p-4 sm:p-5 md:p-8 max-w-[1400px]">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold bg-primary text-white">
              {isCaregiver ? <Shield className="size-3.5" /> : <Heart className="size-3.5" />}
              {isCaregiver ? 'Caregiver Command Hub' : 'Patient Health Profile'}
            </span>
            {isCaregiver && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <MessageCircle className="size-3" />
                Gateway: {activeProvider.toUpperCase()}
              </span>
            )}
          </div>
          <h1 className="text-[22px] sm:text-[26px] font-bold text-deep-navy">
            {isCaregiver ? 'Elders & WhatsApp Care Circle' : 'Connect Your Caregiver'}
          </h1>
          <p className="mt-1 text-[14px] text-on-surface-variant">
            {isCaregiver
              ? 'Enter your elder’s WhatsApp number. CareDesk sends them an intro YES/NO prompt and starts daily AI check-ins once they confirm.'
              : 'Patients can connect 1 caregiver to share lab results, monitor vital trends, and coordinate care.'}
          </p>
        </div>

        <Button variant="outline" onClick={() => fetchData(false)} className="self-start sm:self-auto">
          <RefreshCw className="mr-2 size-4" />
          Refresh Status
        </Button>
      </div>

      {!isCaregiver && (
        <div className="mb-6 rounded-2xl border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
          <Info className="size-5 text-primary shrink-0 mt-0.5" />
          <div className="text-[13px] text-on-surface leading-relaxed">
            <strong>Caregiver Limit:</strong> For patients, the caregiver can only be 1.
            {patientAlreadyHasCaregiver
              ? ' You are currently paired with your caregiver below.'
              : ' Connect your caregiver using a Care Code below.'}
          </div>
        </div>
      )}

      {message && (
        <div className="mb-6 glass-panel rounded-2xl p-4 border border-secondary/30 bg-secondary/5 animate-fadeIn flex items-center justify-between gap-3">
          <p className="text-[14px] font-medium text-deep-navy">{message}</p>
          <button onClick={() => setMessage('')} className="text-on-surface-variant hover:text-on-surface p-1">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* WhatsApp-First Elder Onboarding (Caregivers Only) */}
      {isCaregiver && (
        <div className="mb-8">
          <BorderBeam size="md" colorVariant="ocean" strength={0.8} theme="light">
            <form onSubmit={handleLinkWhatsAppElder} className="glass-panel-strong rounded-2xl p-5 sm:p-6 border-2 border-emerald-500/30 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="size-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
                    <MessageCircle className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-[18px] font-bold text-deep-navy">Connect Elder on WhatsApp</h3>
                    <p className="text-[13px] text-on-surface-variant">
                      CareDesk will immediately send an intro asking if they want to connect with you (**YES / NO**).
                    </p>
                  </div>
                </div>
                <span className="self-start sm:self-center text-[11px] font-bold tracking-wider uppercase text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
                  Zero App Required
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-[12px] font-semibold text-deep-navy mb-1">Elder Name</label>
                  <input
                    type="text"
                    required
                    value={elderName}
                    onChange={(e) => setElderName(e.target.value)}
                    placeholder="e.g. Maa (Sita Devi)"
                    className="w-full rounded-xl bg-white/80 border border-outline-variant/60 focus:border-emerald-600 px-3.5 py-2.5 text-[14px] text-deep-navy outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[12px] font-semibold text-deep-navy mb-1">WhatsApp Number (with country code)</label>
                  <div className="relative">
                    <Phone className="size-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={elderPhone}
                      onChange={(e) => setElderPhone(e.target.value)}
                      placeholder="e.g. +91 98765 43210"
                      className="w-full rounded-xl bg-white/80 border border-outline-variant/60 focus:border-emerald-600 pl-9 pr-3.5 py-2.5 text-[14px] text-deep-navy outline-none"
                    />
                  </div>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[12px] font-semibold text-deep-navy mb-1">Relation</label>
                  <input
                    type="text"
                    value={elderRelation}
                    onChange={(e) => setElderRelation(e.target.value)}
                    placeholder="Mother / Father / Grandfather"
                    className="w-full rounded-xl bg-white/80 border border-outline-variant/60 focus:border-emerald-600 px-3.5 py-2.5 text-[14px] text-deep-navy outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-outline-variant/30">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] font-medium text-deep-navy">
                    <input
                      type="checkbox"
                      checked={checkinEnabled}
                      onChange={(e) => setCheckinEnabled(e.target.checked)}
                      className="rounded border-outline-variant text-emerald-600 focus:ring-emerald-500"
                    />
                    <BellRing className="size-4 text-emerald-700" />
                    <span>Enable Daily CareDesk AI Check-in</span>
                  </label>

                  {checkinEnabled && (
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] text-on-surface-variant">Daily at:</span>
                      <input
                        type="time"
                        value={checkinTime}
                        onChange={(e) => setCheckinTime(e.target.value)}
                        className="rounded-lg bg-white border border-outline-variant/60 px-2.5 py-1 text-[13px] text-deep-navy outline-none"
                      />
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={linkingElder || !elderName.trim() || !elderPhone.trim()}
                  className="btn-primary-gradient px-6 py-2.5 text-[14px] font-bold h-[42px] shrink-0"
                >
                  {linkingElder ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Sending WhatsApp Request...
                    </>
                  ) : (
                    'Send WhatsApp Connection Request'
                  )}
                </Button>
              </div>
            </form>
          </BorderBeam>
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-fadeIn py-4">
          <div className="flex justify-center py-4">
            <AiOrb size={20} state="connecting" statusText="Loading elder WhatsApp profiles...." />
          </div>
        </div>
      ) : (
        <>
          {notifications.length > 0 && (
            <div className="mb-8">
              <h2 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-deep-navy">
                <Bell className="size-4 text-secondary" /> Care Alerts
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-white font-bold">
                  {notifications.length}
                </span>
              </h2>
              <div className="space-y-2">
                {notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="glass-panel rounded-xl p-3.5 flex items-center justify-between border border-secondary/20">
                    <div className="min-w-0 pr-3">
                      <p className="text-[13px] font-semibold text-deep-navy">{n.title}</p>
                      {n.body && <p className="text-[12px] text-on-surface-variant truncate">{n.body}</p>}
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => handleMarkRead(n.id)} className="shrink-0 hover:bg-surface-container text-xs">
                      <Check className="mr-1 size-3 text-emerald-600" /> Dismiss
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* WhatsApp Elders List (Caregivers) */}
          {isCaregiver && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <MessageCircle className="size-5 text-emerald-700" />
                  <h2 className="text-[17px] font-bold text-deep-navy">
                    Linked Elders via WhatsApp ({elders.length})
                  </h2>
                </div>
                <span className="text-[12px] text-on-surface-variant">Consent-gated real-time sync</span>
              </div>

              {elders.length === 0 ? (
                <div className="glass-panel organic-radius flex flex-col items-center justify-center py-12 text-center p-6 border border-white">
                  <div className="size-14 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 mb-3">
                    <MessageCircle className="size-7" />
                  </div>
                  <h3 className="text-[16px] font-bold text-deep-navy">No Elders Linked on WhatsApp Yet</h3>
                  <p className="mt-1 text-[13px] text-on-surface-variant max-w-md">
                    Enter your elder&apos;s WhatsApp number above to send them a friendly intro with YES / NO confirmation.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {elders.map((elder) => {
                    const isAccepted = elder.consent_status === 'accepted'
                    const isDeclined = elder.consent_status === 'declined'
                    const isBusy = busyElderId === elder.id
                    const draft = scheduleDrafts[elder.id] || {
                      enabled: elder.daily_checkin_enabled,
                      time: elder.daily_checkin_time || '09:00',
                    }
                    const initials =
                      elder.name
                        .split(' ')
                        .map((p) => p[0])
                        .filter(Boolean)
                        .slice(0, 2)
                        .join('')
                        .toUpperCase() || 'EL'

                    const manualInviteText = `Namaste ${elder.name}! CareDesk wants to connect with you for your family caregiver. Reply YES to confirm or NO to decline.`

                    return (
                      <div key={elder.id} className="glass-panel-strong rounded-2xl p-5 border border-white shadow-sm flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-3">
                            <div className="flex items-center gap-3">
                              <div className="size-11 rounded-full bg-emerald-100 flex items-center justify-center font-bold text-emerald-900 text-sm border border-emerald-200">
                                {initials}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-[15px] font-bold text-deep-navy">{elder.name}</h4>
                                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-surface-container border border-outline-variant/30 text-on-surface-variant">
                                    {elder.relationship || 'Elder'}
                                  </span>
                                  {isAccepted ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                      <CheckCircle2 className="size-3" />
                                      Confirmed (YES)
                                    </span>
                                  ) : isDeclined ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                                      <XCircle className="size-3" />
                                      Declined (NO)
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                      <Clock className="size-3" />
                                      Pending YES/NO Reply
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12px] font-mono text-on-surface-variant mt-0.5">
                                  WhatsApp +{elder.phone_number}
                                </p>
                              </div>
                            </div>

                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={isBusy}
                              onClick={() => handleRemoveElder(elder.id, elder.name)}
                              title="Disconnect elder"
                              className="text-on-surface-variant hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>

                          {/* Consent Status / Error Guidance */}
                          {!isAccepted && (
                            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[12px] text-amber-950 space-y-2">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="size-4 text-amber-700 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-semibold">
                                    {isDeclined
                                      ? 'Elder declined the connection prompt on WhatsApp.'
                                      : 'Waiting for elder to reply YES on WhatsApp.'}
                                  </p>
                                  {elder.consent_error && (
                                    <p className="mt-1 text-[11px] text-amber-800">
                                      Gateway note: {elder.consent_error}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleResendConsent(elder.id)}
                                  className="h-7 text-[11px] bg-white border-amber-300"
                                >
                                  {isBusy ? <Loader2 className="mr-1 size-3 animate-spin" /> : <RefreshCw className="mr-1 size-3" />}
                                  Resend WhatsApp Invite
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleCopyText(manualInviteText, `invite-${elder.id}`)}
                                  className="h-7 text-[11px] bg-white border-amber-300"
                                >
                                  <Copy className="mr-1 size-3" />
                                  {copiedId === `invite-${elder.id}` ? 'Copied!' : 'Copy Invite Text'}
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Daily AI Check-in Controls */}
                          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low/60 p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-deep-navy cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draft.enabled}
                                  onChange={(e) =>
                                    setScheduleDrafts((prev) => ({
                                      ...prev,
                                      [elder.id]: { ...draft, enabled: e.target.checked },
                                    }))
                                  }
                                />
                                <BellRing className="size-3.5 text-emerald-700" />
                                <span>Daily AI Check-in</span>
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="time"
                                  value={draft.time}
                                  onChange={(e) =>
                                    setScheduleDrafts((prev) => ({
                                      ...prev,
                                      [elder.id]: { ...draft, time: e.target.value },
                                    }))
                                  }
                                  className="rounded-lg bg-white border border-outline-variant/50 px-2 py-0.5 text-[12px]"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleSaveSchedule(elder.id)}
                                  className="h-7 text-[11px]"
                                >
                                  Save
                                </Button>
                              </div>
                            </div>

                            {isAccepted && (
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] text-on-surface-variant">
                                  {elder.last_checkin_sent_at
                                    ? `Last AI check-in: ${new Date(elder.last_checkin_sent_at).toLocaleString()}`
                                    : 'No proactive check-in sent yet'}
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleSendCheckinNow(elder.id)}
                                  className="h-7 text-[11px] border-emerald-500/40 text-emerald-800 hover:bg-emerald-50"
                                >
                                  {isBusy ? <Loader2 className="mr-1 size-3 animate-spin" /> : <Sparkles className="mr-1 size-3" />}
                                  Send AI Check-in Now
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>

                        {isAccepted && (
                          <div className="pt-3 border-t border-outline-variant/30 flex flex-wrap items-center gap-2">
                            <Link
                              href="/dashboard/messages"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200"
                            >
                              <Mail className="size-3.5" />
                              <span>WhatsApp Feed</span>
                            </Link>
                            <Link
                              href={`/dashboard/analytics?view=${elder.elder_id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-secondary/10 text-secondary hover:bg-secondary/20"
                            >
                              <BarChart3 className="size-3.5" />
                              <span>Medical Stats</span>
                            </Link>
                            <Link
                              href={`/dashboard/chat?patient=${elder.elder_id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-primary text-white hover:bg-primary/90"
                            >
                              <MessageSquare className="size-3.5" />
                              <span>Ask AI</span>
                            </Link>
                            <Link
                              href={`/dashboard/reports?patientId=${elder.elder_id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-surface-container hover:bg-surface-container-high text-deep-navy"
                            >
                              <FileText className="size-3.5" />
                              <span>Reports</span>
                            </Link>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Legacy / Patient Care Code Pairing */}
          {( !isCaregiver || appOnlyAccepted.length > 0 || true ) && (
            <div className="mt-8 border-t border-outline-variant/30 pt-6">
              {isCaregiver ? (
                <button
                  type="button"
                  onClick={() => setShowLegacyCareCode(!showLegacyCareCode)}
                  className="flex items-center gap-2 text-[13px] font-semibold text-on-surface-variant hover:text-deep-navy"
                >
                  <Ticket className="size-4" />
                  <span>Legacy App-to-App Care Code Pairing (Optional)</span>
                  {showLegacyCareCode ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </button>
              ) : null}

              {(showLegacyCareCode || !isCaregiver) && !patientAlreadyHasCaregiver && (
                <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
                  <div className="lg:col-span-6 glass-panel-strong rounded-2xl p-5 border border-outline-variant/40 space-y-3">
                    <h3 className="text-[16px] font-bold text-deep-navy">Enter Care Code</h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={acceptCode}
                        onChange={(e) => setAcceptCode(e.target.value.toUpperCase())}
                        placeholder="e.g. CARE-782"
                        className="flex-1 rounded-xl bg-white border border-outline-variant/60 px-3.5 py-2 font-mono font-bold uppercase text-deep-navy"
                      />
                      <Button onClick={handleAcceptCode} disabled={accepting || !acceptCode.trim()} className="btn-primary-gradient">
                        {accepting ? <Loader2 className="size-4 animate-spin" /> : 'Pair'}
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-6 glass-panel rounded-2xl p-5 border border-outline-variant/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[16px] font-bold text-deep-navy">Generate Care Code</h3>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={handleGenerateQuickCareCode} disabled={inviting}>
                          {inviting ? <Loader2 className="size-3 animate-spin" /> : 'New Code'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setShowInviteModal(!showInviteModal)}>
                          Email
                        </Button>
                      </div>
                    </div>
                    {(activeCareCode || invites[0]?.token) && (
                      <div className="flex items-center justify-between bg-surface-container rounded-xl px-4 py-2.5">
                        <code className="font-mono font-bold text-[18px] text-deep-navy">{activeCareCode || invites[0]?.token}</code>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => handleCopyText(activeCareCode || invites[0]?.token, 'code')}>
                            {copiedId === 'code' ? 'Copied' : 'Copy'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleShareWhatsApp(activeCareCode || invites[0]?.token)}>
                            WhatsApp
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleShareSMS(activeCareCode || invites[0]?.token)}>
                            <Share2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                    {showInviteModal && (
                      <div className="flex gap-2 pt-2">
                        <input
                          type="email"
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="email@example.com"
                          className="flex-1 rounded-xl bg-white border border-outline-variant/60 px-3 py-1.5 text-sm"
                        />
                        <Button size="sm" onClick={handleInviteWithEmail} disabled={inviting || !inviteEmail.trim()}>
                          Send
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {appOnlyAccepted.length > 0 && (
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {appOnlyAccepted.map((m) => (
                    <div key={m.id} className="glass-panel rounded-xl p-4 flex items-center justify-between border border-outline-variant/30">
                      <div>
                        <p className="font-bold text-deep-navy text-sm">{m.display_name || 'Connected Account'}</p>
                        <p className="text-xs text-on-surface-variant">{m.relation || 'Web Pairing'}</p>
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => handleRemoveAppMember(m.id)}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function FamilyPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 flex justify-center">
          <AiOrb size={20} state="connecting" statusText="Loading connection hub...." />
        </div>
      }
    >
      <FamilyContent />
    </Suspense>
  )
      }
