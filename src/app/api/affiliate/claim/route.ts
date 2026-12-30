import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { AFFILIATE_COOKIE_NAME, REF_SLUG_REGEX } from '@/lib/plans'
import { assignReferrerIfUnset } from '@/lib/billing/webhooks'

/**
 * POST /api/affiliate/claim
 * Attaches the HTTP-only `cd_ref` cookie (set from `?ref=<slug>`) to the
 * signed-in user's `users.referred_by` column once (never overwrites).
 * Closes the attribution gap for email/password sign-ups that do not pass
 * through the OAuth `/api/auth/callback` route.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }

    const refSlug = request.cookies.get(AFFILIATE_COOKIE_NAME)?.value?.trim()
    if (!refSlug || !REF_SLUG_REGEX.test(refSlug)) {
      return NextResponse.json({ ok: true, claimed: false })
    }

    await assignReferrerIfUnset(user.id, refSlug)
    return NextResponse.json({ ok: true, claimed: true, ref: refSlug })
  } catch (err) {
    console.error('Affiliate claim error:', err)
    return NextResponse.json({ ok: false, error: 'Failed to claim referral' }, { status: 500 })
  }
}
