import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getDodoClient, isDodoConfigured } from '@/lib/dodo'
import { getDodoProductId, isBillingEnabled } from '@/lib/plans'

const checkoutSchema = z.object({
  planTier: z.enum(['pro', 'max']),
  interval: z.enum(['monthly', 'yearly']),
})

export async function POST(request: NextRequest) {
  if (!isBillingEnabled() || !isDodoConfigured()) {
    return NextResponse.json(
      { error: 'International paid checkout is rolling out shortly. Enjoy Free Beta access for now.' },
      { status: 503 }
    )
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user || !user.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = checkoutSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid plan or interval' }, { status: 400 })
    }

    const { planTier, interval } = parsed.data
    const productId = getDodoProductId(planTier, interval)
    if (!productId) {
      return NextResponse.json(
        { error: 'Dodo product ID is not configured for this plan yet.' },
        { status: 503 }
      )
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.caredesk.site'
    const dodo = getDodoClient()
    const session = await dodo.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: {
        email: user.email,
        name:
          (user.user_metadata?.full_name as string | undefined) ||
          user.email.split('@')[0],
      },
      metadata: {
        user_id: user.id,
        plan_tier: planTier,
        interval,
      },
      return_url: `${appUrl}/dashboard/settings?billing=returned`,
    })

    return NextResponse.json({
      checkout_url: session.checkout_url,
      session_id: session.session_id,
    })
  } catch (error) {
    console.error('Dodo checkout session error:', error)
    return NextResponse.json({ error: 'Unable to start checkout session' }, { status: 500 })
  }
}
