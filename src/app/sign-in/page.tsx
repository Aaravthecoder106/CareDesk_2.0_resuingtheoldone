'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Logo } from '@/components/logo'
import { createBrowserSupabaseClient } from '@/lib/supabase/client'
import { sanitizeRedirectPath } from '@/lib/safe-redirect'
import { Loader2, AlertCircle } from 'lucide-react'

function SignInContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectUrl = sanitizeRedirectPath(searchParams.get('redirect'))
  const errorParam = searchParams.get('error')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState(errorParam || '')

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage('')
    setLoading(true)

    try {
      const supabase = createBrowserSupabaseClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setErrorMessage(error.message)
        setLoading(false)
        return
      }

      if (data.session) {
        router.push(redirectUrl)
        router.refresh()
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to sign in')
      setLoading(false)
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage('')
    setOauthLoading(true)

    try {
      const supabase = createBrowserSupabaseClient()
      const origin = window.location.origin
      const callbackUrl = `${origin}/api/auth/callback?next=${encodeURIComponent(redirectUrl)}`

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl,
        },
      })

      if (error) {
        setErrorMessage(error.message)
        setOauthLoading(false)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed')
      setOauthLoading(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center p-6 bg-[#FAF8F4] overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 cd-grid-pattern [mask-image:radial-gradient(ellipse_75%_65%_at_50%_20%,#000_35%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-[-10%] w-[460px] h-[460px] rounded-full bg-[#0F766E]/[0.09] blur-[100px]"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <Logo size="md" className="justify-center" />
          <h1 className="mt-5 font-serif text-[44px] leading-[1.06] tracking-[-0.025em] text-[#0F172A]">
            Welcome <span className="italic text-[#0F766E]">back.</span>
          </h1>
          <p className="mt-2 text-[14.5px] text-[#475569]">Sign in to your CareDesk workspace</p>
        </div>

        <div className="rounded-3xl border border-[#0F172A]/[0.08] bg-white/95 backdrop-blur-xl p-8 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.10)]">
          {errorMessage && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-[13px] text-rose-800">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={oauthLoading || loading}
            className="flex w-full items-center justify-center gap-3 rounded-full border border-[#0F172A]/[0.12] bg-[#FAF8F4] px-4 py-2.5 text-[14px] font-semibold text-[#0F172A] hover:bg-white hover:border-[#0F172A]/25 transition-all disabled:opacity-50"
          >
            {oauthLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            Continue with Google
          </button>

          <div className="relative my-6 text-center text-xs text-[#64748B]">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#0F172A]/[0.08]" />
            </div>
            <span className="relative bg-white px-3 uppercase tracking-[0.1em] text-[10.5px] font-semibold">
              Or continue with email
            </span>
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#0F172A] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-[#0F172A]/[0.12] bg-[#FAF8F4]/70 px-3.5 py-2.5 text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 transition-all"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#0F172A] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#0F172A]/[0.12] bg-[#FAF8F4]/70 px-3.5 py-2.5 text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={loading || oauthLoading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#0F172A] px-4 py-3 text-[14px] font-semibold text-[#FAF8F4] hover:bg-[#1E293B] transition-all shadow-sm disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-[#64748B]">
            Don&apos;t have an account?{' '}
            <Link
              href={`/sign-up${redirectUrl !== '/dashboard' ? `?redirect=${encodeURIComponent(redirectUrl)}` : ''}`}
              className="font-semibold text-[#0F766E] hover:underline"
            >
              Sign up
            </Link>
          </p>
        </div>

        <div className="mt-6 text-center">
          <Link href="/" className="text-[13px] font-medium text-[#64748B] hover:text-[#0F172A] transition-colors">
            ← Back to home
          </Link>
        </div>
      </div>
    </main>
  )
}

function SignInFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6 bg-background">
      <div className="w-full max-w-sm flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-secondary" />
      </div>
    </main>
  )
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInFallback />}>
      <SignInContent />
    </Suspense>
  )
}
