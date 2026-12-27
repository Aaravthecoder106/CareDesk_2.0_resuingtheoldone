import { NextResponse } from 'next/server'

/**
 * POST /api/razorpay/verify
 * Verification is performed server-side via signed webhooks (/api/webhooks/razorpay).
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: 'Payment verification is handled automatically via signed webhook events.' },
    { status: 410 }
  )
}
