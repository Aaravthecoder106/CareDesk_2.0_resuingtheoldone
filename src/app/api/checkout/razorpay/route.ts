import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { getRazorpay, isRazorpayConfigured } from '@/lib/razorpay'
import { getRazorpayAmountPaise, isBillingEnabled } from '@/lib/plans'

const checkoutSchema = z.object({
  planTier: z.enum(['pro', 'max']),
  interval: z.enum(['monthly', 'yearly']),
})

export async function POST(request: NextRequest) {
  if (!isBillingEnabled() || !isRazorpayConfigured()) {
    return NextResponse.json(
      { error: 'INR paid checkout is rolling out shortly. Enjoy Free Beta access for now.' },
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
    // Amount is ALWAYS computed server-side from src/config/plans.json
    const amountPaise = getRazorpayAmountPaise(planTier, interval)
    const razorpay = getRazorpay()

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `cd_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        user_id: user.id,
        plan_tier: planTier,
        interval,
      },
    })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createAdminSupabaseClient() as any
    const { error: dbError } = await admin.from('razorpay_orders').insert({
      order_id: order.id,
      user_id: user.id,
      plan_tier: planTier,
      interval,
      amount_paise: amountPaise,
      currency: 'INR',
      status: 'created',
    })
    if (dbError) {
      throw new Error(`Failed to persist order: ${dbError.message}`)
    }

    return NextResponse.json({
      orderId: order.id,
      amount: amountPaise,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
      planTier,
      interval,
    })
  } catch (error) {
    console.error('Razorpay checkout error:', error)
    return NextResponse.json({ error: 'Unable to create Razorpay order' }, { status: 500 })
  }
}
