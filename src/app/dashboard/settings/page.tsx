'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/language-context'
import { useAuth, useUser } from '@/components/auth-context'
import { Shield, Lock, Unlock, Loader2, Trash2, Sparkles, LogOut } from 'lucide-react'
import { AiOrb } from '@/components/ai-orb'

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

  useEffect(() => {
    checkPassword()
  }, [])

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
              <Sparkles className="size-4 text-secondary" />
              <CardTitle className="text-sm font-medium">Plan & Access</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold text-deep-navy">CareDesk Pro & Family</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    100% Free & Unlimited
                  </span>
                </div>
                <p className="text-[13px] text-on-surface-variant mt-1">
                  All features are fully unlocked: unlimited AI health chat, report analysis, biomarker tracking, and family member profiles with zero paywalls.
                </p>
              </div>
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
