import { NextResponse } from 'next/server'

/**
 * POST /api/razorpay/cancel
 * Legacy endpoint retained for compatibility.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: 'Subscription cancellation is managed via Account Settings or billing support.' },
    { status: 410 }
  )
}
