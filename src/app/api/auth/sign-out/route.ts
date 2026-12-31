import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const ALLOWED_ORIGINS = new Set([
  'https://caredesk.site',
  'https://www.caredesk.site',
])

function isSameOrigin(request: Request, requestOrigin: string): boolean {
  const candidate = request.headers.get('origin') || request.headers.get('referer')
  if (!candidate) return true // non-browser / direct API callers without cross-site headers
  try {
    const sourceOrigin = new URL(candidate).origin
    if (sourceOrigin === requestOrigin || ALLOWED_ORIGINS.has(sourceOrigin)) return true
    if (process.env.NODE_ENV === 'development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(sourceOrigin)) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  const { origin } = new URL(request.url)
  if (!isSameOrigin(request, origin)) {
    return NextResponse.json({ error: 'Cross-origin sign-out blocked' }, { status: 403 })
  }

  const supabase = await createClient()
  await supabase.auth.signOut()

  return NextResponse.redirect(`${origin}/sign-in`, { status: 302 })
}
