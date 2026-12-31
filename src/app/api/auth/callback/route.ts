import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { AFFILIATE_COOKIE_NAME, REF_SLUG_REGEX } from '@/lib/plans'
import { assignReferrerIfUnset } from '@/lib/billing/webhooks'
import { sanitizeRedirectPath } from '@/lib/safe-redirect'

const ALLOWED_ROLES = new Set(['caregiver', 'patient'])
const ALLOWED_HOSTS = new Set(['caredesk.site', 'www.caredesk.site'])

function isAllowedHost(host: string): boolean {
  const clean = host.split(':')[0].toLowerCase()
  if (ALLOWED_HOSTS.has(clean)) return true
  const vercelUrl = process.env.VERCEL_URL?.split(':')[0].toLowerCase()
  return Boolean(vercelUrl && clean === vercelUrl)
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = sanitizeRedirectPath(searchParams.get('next'))
  const roleParam = searchParams.get('role')

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Only apply initial role from allowlist if user has not already been assigned one.
      const existingRole =
        data.user?.user_metadata?.elder_care_role || data.user?.user_metadata?.role
      if (!existingRole && roleParam && ALLOWED_ROLES.has(roleParam)) {
        await supabase.auth
          .updateUser({
            data: {
              role: roleParam,
              elder_care_role: roleParam,
            },
          })
          .catch(() => {})
      }

      // Attach creator affiliate referrer once if present in cookie
      const refSlug = request.cookies.get(AFFILIATE_COOKIE_NAME)?.value?.trim()
      if (data.user?.id && refSlug && REF_SLUG_REGEX.test(refSlug)) {
        await assignReferrerIfUnset(data.user.id, refSlug).catch(() => {})
      }

      const forwardedHost = request.headers.get('x-forwarded-host')
      const isLocalEnv = process.env.NODE_ENV === 'development'
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      }
      if (forwardedHost && isAllowedHost(forwardedHost)) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`)
      }
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/sign-in?error=Could+not+authenticate`)
}
