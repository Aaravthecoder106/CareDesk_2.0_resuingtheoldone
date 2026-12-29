import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { getRazorpay, isRazorpayConfigured } from '@/lib/razorpay'
import { getRazorpayOrderAmount, isBillingEnabled } from '@/lib/plans'

const checkoutSchema = z.object({
  planTier: z.enum(['pro', 'max']),
  interval: z.enum(['monthly', 'yearly']),
})

export async function POST(request: NextRequest) {
  if (!isBillingEnabled() || !isRazorpayConfigured()) {
    return NextResponse.json(
      { error: 'Checkout is temporarily unavailable. Please try again shortly.' },
      { status: 503 }
    )
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = checkoutSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid plan or interval' }, { status: 400 })
    }

    const { planTier, interval } = parsed.data

    // Strictly enforce currency server-side from IP geo-headers (prevents client currency spoofing)
    const country = (
      request.headers.get('x-vercel-ip-country') ||
      request.headers.get('cf-ipcountry') ||
      ''
    ).toUpperCase()
    const currency: 'INR' | 'USD' = country === 'IN' ? 'INR' : 'USD'

    // Amount in minor units (paise for INR, cents for USD) ALWAYS computed server-side from plans.json
    const amountMinor = getRazorpayOrderAmount(planTier, interval, currency)
    const razorpay = getRazorpay()

    const order = await razorpay.orders.create({
      amount: amountMinor,
      currency,
      receipt: `cd_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        user_id: user.id,
        plan_tier: planTier,
        interval,
        currency,
      },
    })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createAdminSupabaseClient() as any
    const { error: dbError } = await admin.from('razorpay_orders').insert({
      order_id: order.id,
      user_id: user.id,
      plan_tier: planTier,
      interval,
      amount_paise: amountMinor,
      currency,
      status: 'created',
    })
    if (dbError) {
      throw new Error(`Failed to persist order: ${dbError.message}`)
    }

    return NextResponse.json({
      orderId: order.id,
      amount: amountMinor,
      currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      planTier,
      interval,
    })
  } catch (error) {
    console.error('Razorpay checkout error:', error)
    return NextResponse.json({ error: 'Unable to create Razorpay order' }, { status: 500 })
  }
}
