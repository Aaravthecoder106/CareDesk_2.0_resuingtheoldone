import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { env } from '@/env'
import { AFFILIATE_COOKIE_MAX_AGE, AFFILIATE_COOKIE_NAME, REF_SLUG_REGEX } from '@/lib/plans'
import type { Database } from './types'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  // Capture creator affiliate referral param (?ref=...) into HTTP-only cookie (30-day window)
  const refParam = request.nextUrl.searchParams.get('ref')?.trim()
  if (refParam && REF_SLUG_REGEX.test(refParam) && !request.cookies.has(AFFILIATE_COOKIE_NAME)) {
    supabaseResponse.cookies.set(AFFILIATE_COOKIE_NAME, refParam, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: AFFILIATE_COOKIE_MAX_AGE,
    })
  }

  // Safeguard: If Supabase redirects to site root with ?code=..., forward to auth callback
  if (request.nextUrl.searchParams.has('code') && !pathname.startsWith('/api/auth')) {
    const callbackUrl = request.nextUrl.clone()
    callbackUrl.pathname = '/api/auth/callback'
    return NextResponse.redirect(callbackUrl)
  }

  const isPublicRoute =
    pathname === '/' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sign-in') ||
    pathname.startsWith('/sign-up') ||
    pathname.startsWith('/preview') ||
    pathname.startsWith('/pricing') ||
    pathname.startsWith('/about') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/refund-policy') ||
    pathname.startsWith('/contact') ||
    pathname.startsWith('/api/public') ||
    pathname.startsWith('/api/auth') ||
    pathname === '/api/affiliate/claim' ||
    pathname.startsWith('/api/razorpay/webhook') ||
    pathname.startsWith('/api/webhooks/razorpay') ||
    pathname.startsWith('/api/webhooks/dodo')

  // If user is not signed in and attempting to access a protected route
  if (!user && !isPublicRoute) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = '/sign-in'
    url.searchParams.set('redirect', pathname)
    return NextResponse.redirect(url)
  }

  // If user is already signed in and attempting to access sign-in / sign-up
  if (user && (pathname.startsWith('/sign-in') || pathname.startsWith('/sign-up'))) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
