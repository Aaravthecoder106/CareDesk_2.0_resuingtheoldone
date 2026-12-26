'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/language-context'
import { useAuth, useUser } from '@/components/auth-context'
import {
  Shield,
  Lock,
  Unlock,
  Loader2,
  Trash2,
  Sparkles,
  LogOut,
  Bell,
  AlertTriangle,
  ArrowRight,
  PauseCircle,
  PlayCircle,
} from 'lucide-react'
import { AiOrb } from '@/components/ai-orb'

interface BillingStatus {
  billingEnabled: boolean
  tier: string
  plan: { name: string }
  usage: {
    scansUsed: number
    aiQuestionsUsed: number
    scansLimit: number
    aiQuestionsLimit: number
  }
  subscription: {
    status: string
    gateway: string | null
    currentPeriodEnd: string | null
    cancelAtPeriodEnd: boolean
  }
}

interface CheckinPrefs {
  enabled: boolean
  cadence: 'daily' | 'three_per_week' | 'weekly'
  preferredHour: number
  preferredMinute: 0 | 30
  pausedUntil: string | null
  timezone: string
  channel: 'email' | 'in_app' | 'whatsapp'
}

export default function SettingsPage() {
  const { t } = useLanguage()
  const { signOut } = useAuth()
  const { user } = useUser()
  const [signingOut, setSigningOut] = useState(false)
  const [hasPassword, setHasPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [password, setPassword] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [billing, setBilling] = useState<BillingStatus | null>(null)
  const [checkins, setCheckins] = useState<CheckinPrefs>({
    enabled: true,
    cadence: 'daily',
    preferredHour: 8,
    preferredMinute: 30,
    pausedUntil: null,
    timezone: 'Asia/Kolkata',
    channel: 'email',
  })
  const [savingCheckins, setSavingCheckins] = useState(false)
  const [checkinMsg, setCheckinMsg] = useState('')

  // DPDP 1-click data deletion state
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleteAccountToo, setDeleteAccountToo] = useState(false)
  const [deletingData, setDeletingData] = useState(false)
  const [deleteMsg, setDeleteMsg] = useState('')

  useEffect(() => {
    checkPassword()
    fetchBillingAndCheckins()
  }, [])

  async function fetchBillingAndCheckins() {
    try {
      const [billRes, chkRes] = await Promise.all([
        fetch('/api/subscription/status'),
        fetch('/api/checkins/preferences'),
      ])
      if (billRes.ok) setBilling(await billRes.json())
      if (chkRes.ok) {
        const data = await chkRes.json()
        const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone
        setCheckins({
          enabled: data.enabled ?? true,
          cadence: data.cadence ?? 'daily',
          preferredHour: data.preferredHour ?? 8,
          preferredMinute: data.preferredMinute ?? 30,
          pausedUntil: data.pausedUntil ?? null,
          timezone: data.timezone || browserTz || 'Asia/Kolkata',
          channel: data.channel ?? 'email',
        })
      }
    } catch {
      // Non-blocking
    }
  }

  async function saveCheckinSettings(override: Partial<CheckinPrefs> & { pauseDays?: number } = {}) {
    setSavingCheckins(true)
    setCheckinMsg('')
    try {
      const next = { ...checkins, ...override }
      const res = await fetch('/api/checkins/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: next.enabled,
          cadence: next.cadence,
          preferredHour: next.preferredHour,
          preferredMinute: next.preferredMinute,
          timezone: next.timezone,
          channel: next.channel,
          ...(override.pauseDays !== undefined ? { pauseDays: override.pauseDays } : {}),
        }),
      })
      if (!res.ok) throw new Error('Could not save preferences')
      await fetchBillingAndCheckins()
      setCheckinMsg('Check-in preferences saved.')
    } catch {
      setCheckinMsg('Failed to save check-in preferences.')
    } finally {
      setSavingCheckins(false)
    }
  }

  async function handleDeleteAllData() {
    if (deleteConfirm.trim() !== 'DELETE') return
    setDeletingData(true)
    setDeleteMsg('')
    try {
      const res = await fetch('/api/account/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE', deleteAccount: deleteAccountToo }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Delete failed')
      setDeleteConfirm('')
      if (data.deletedAccount) {
        await signOut()
        window.location.assign('/sign-in')
        return
      }
      setDeleteMsg('All health records, uploaded reports, chats, and alerts have been permanently deleted.')
    } catch (err) {
      setDeleteMsg(err instanceof Error ? err.message : 'Failed to delete health data')
    } finally {
      setDeletingData(false)
    }
  }

  async function checkPassword() {
    try {
      const res = await fetch('/api/library/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status' }),
      })
      const data = await res.json()
      setHasPassword(!!data.locked)
    } catch {
      console.error('Failed to check password')
    }
    setLoading(false)
  }

  async function handleSetPassword() {
    if (!password.trim()) return
    setActionLoading(true)
    setMessage('')
    try {
      const res = await fetch('/api/library/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set', password }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage(t('settings.libraryPassword.success'))
        setPassword('')
        setHasPassword(true)
      } else {
        setMessage(data.error || t('settings.libraryPassword.setError'))
      }
    } catch {
      setMessage(t('settings.libraryPassword.setError'))
    }
    setActionLoading(false)
  }

  async function handleRemovePassword() {
    setActionLoading(true)
    setMessage('')
    try {
      const res = await fetch('/api/library/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove' }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessage(t('settings.libraryPassword.removed'))
        setHasPassword(false)
      }
    } catch {
      setMessage(t('settings.libraryPassword.removeError'))
    }
    setActionLoading(false)
  }

  const isPaused = !!checkins.pausedUntil && new Date(checkins.pausedUntil).getTime() > Date.now()

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[960px] mx-auto">
      <div className="mb-8">
        <h1 className="font-serif text-[clamp(2rem,3.4vw,2.85rem)] leading-[1.08] tracking-[-0.025em] text-[#0F172A]">
          {t('settings.title')}
        </h1>
        <p className="mt-1.5 text-[14px] text-[#475569]">
          {t('settings.subtitle')}
        </p>
      </div>

      <div className="space-y-6">
        {/* Subscription & Billing */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-[#0F766E]" />
              <CardTitle className="text-sm font-medium">Plan &amp; Billing</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[15px] font-semibold text-[#0F172A]">
                    {billing?.plan.name || 'CareDesk Free Beta'}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    {billing?.billingEnabled ? billing.subscription.status : 'Free Beta Active'}
                  </span>
                </div>
                <p className="text-[13px] text-[#64748B] mt-1">
                  {billing?.billingEnabled
                    ? `${billing.usage.scansUsed} / ${billing.usage.scansLimit} scans · ${billing.usage.aiQuestionsUsed} / ${billing.usage.aiQuestionsLimit} AI Q&As`
                    : 'All features are currently open while paid Razorpay/Dodo plans roll out.'}
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F172A] text-white px-4 py-2 text-[13px] font-semibold hover:bg-[#1E293B] transition-colors shrink-0"
              >
                <span>View Plans</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Gentle Check-Ins & Timezone */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="size-4 text-[#0F766E]" />
              <CardTitle className="text-sm font-medium">Gentle Check-In Reminders</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-[13px] text-[#64748B]">
              Calm morning nudges in your local timezone — automatically skipped if you already logged today, with quiet hours from 9:00 PM to 8:00 AM.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-[12.5px] font-medium text-[#334155] space-y-1">
                <span>Cadence</span>
                <select
                  value={checkins.cadence}
                  onChange={(e) =>
                    setCheckins((p) => ({
                      ...p,
                      cadence: e.target.value as CheckinPrefs['cadence'],
                    }))
                  }
                  className="w-full rounded-xl border border-[#0F172A]/15 bg-white px-3 py-2 text-[13.5px]"
                >
                  <option value="daily">Daily gentle check-in</option>
                  <option value="three_per_week">3× per week</option>
                  <option value="weekly">Weekly summary</option>
                </select>
              </label>

              <label className="text-[12.5px] font-medium text-[#334155] space-y-1">
                <span>Preferred Hour</span>
                <select
                  value={checkins.preferredHour}
                  onChange={(e) =>
                    setCheckins((p) => ({ ...p, preferredHour: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-[#0F172A]/15 bg-white px-3 py-2 text-[13.5px]"
                >
                  {[7, 8, 9, 10, 11, 18, 19, 20].map((hr) => (
                    <option key={hr} value={hr}>
                      {hr}:30 {hr < 12 ? 'AM' : 'PM'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[12.5px] font-medium text-[#334155] space-y-1">
                <span>Timezone</span>
                <input
                  type="text"
                  value={checkins.timezone}
                  onChange={(e) => setCheckins((p) => ({ ...p, timezone: e.target.value }))}
                  className="w-full rounded-xl border border-[#0F172A]/15 bg-white px-3 py-2 text-[13.5px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                size="sm"
                disabled={savingCheckins}
                onClick={() => saveCheckinSettings()}
                className="rounded-full bg-[#0F766E] hover:bg-[#0D655E] text-white px-5"
              >
                {savingCheckins && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                Save Reminders
              </Button>

              {isPaused ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={savingCheckins}
                  onClick={() => saveCheckinSettings({ pauseDays: 0 })}
                  className="rounded-full"
                >
                  <PlayCircle className="mr-1.5 size-3.5" />
                  Resume Check-Ins
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={savingCheckins}
                  onClick={() => saveCheckinSettings({ pauseDays: 7 })}
                  className="rounded-full"
                >
                  <PauseCircle className="mr-1.5 size-3.5" />
                  Pause 7 Days
                </Button>
              )}

              {checkinMsg && <span className="text-[12.5px] text-[#0F766E]">{checkinMsg}</span>}
            </div>
          </CardContent>
        </Card>

        {/* Library Password */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              {hasPassword ? <Lock className="size-4" /> : <Unlock className="size-4" />}
              <CardTitle className="text-sm font-medium">{t('settings.libraryPassword')}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-2">
                <AiOrb size={20} state="searching" statusText="Checking security credentials...." />
              </div>
            ) : hasPassword ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  {t('settings.libraryPassword.protected')}
                </p>
                <Button variant="destructive" size="sm" onClick={handleRemovePassword} disabled={actionLoading} className="w-full sm:w-auto">
                  {actionLoading ? <Loader2 className="mr-2 size-3 animate-spin" /> : <Trash2 className="mr-2 size-3" />}
                  {t('settings.libraryPassword.remove')}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('settings.libraryPassword.setPlaceholder')}
                  className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <Button onClick={handleSetPassword} disabled={actionLoading || !password.trim()} className="w-full sm:w-auto">
                  {actionLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Shield className="mr-2 size-4" />}
                  {t('settings.libraryPassword.set')}
                </Button>
              </div>
            )}
            {message && (
              <p className="mt-2 text-sm text-muted-foreground">{message}</p>
            )}
          </CardContent>
        </Card>

        {/* DPDP Privacy & 1-Click Data Deletion */}
        <Card className="border-red-200/80 bg-red-50/30">
          <CardHeader>
            <div className="flex items-center gap-2 text-red-800">
              <AlertTriangle className="size-4" />
              <CardTitle className="text-sm font-semibold">Privacy &amp; Delete All My Health Data (DPDP)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[13px] text-[#475569]">
              Your uploaded PDFs and extracted readings are encrypted in private storage and isolated with Row-Level Security.
              You can permanently delete every report, lab reading, medication, chat, and alert right now.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <input
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder='Type DELETE to confirm'
                className="sm:w-56 rounded-xl border border-red-200 bg-white px-3 py-2 text-[13.5px] outline-none focus:ring-2 focus:ring-red-300"
              />
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteConfirm.trim() !== 'DELETE' || deletingData}
                onClick={handleDeleteAllData}
                className="rounded-full px-5"
              >
                {deletingData ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <Trash2 className="mr-2 size-3.5" />}
                Delete All My Health Data
              </Button>
            </div>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] cursor-pointer">
              <input
                type="checkbox"
                checked={deleteAccountToo}
                onChange={(e) => setDeleteAccountToo(e.target.checked)}
                className="rounded"
              />
              Also permanently delete my CareDesk login account
            </label>
            {deleteMsg && <p className="text-[13px] font-medium text-red-800">{deleteMsg}</p>}
          </CardContent>
        </Card>

        {/* Account */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">{t('settings.account.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[14px] font-semibold text-[#0F172A]">
                {user?.fullName || user?.firstName || 'CareDesk Account'}
              </p>
              <p className="text-[13px] text-[#64748B]">
                {user?.email || t('settings.account.desc')}
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              disabled={signingOut}
              className="rounded-full px-5 h-9 w-full sm:w-auto font-semibold"
              onClick={async () => {
                setSigningOut(true)
                try {
                  await signOut()
                } finally {
                  window.location.assign('/sign-in')
                }
              }}
            >
              {signingOut ? <Loader2 className="mr-2 size-4 animate-spin" /> : <LogOut className="mr-2 size-4" />}
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
