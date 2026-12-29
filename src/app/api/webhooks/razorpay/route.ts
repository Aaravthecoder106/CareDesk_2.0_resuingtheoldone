import { NextResponse, type NextRequest } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay'
import { isValidInterval, isValidPaidTier } from '@/lib/plans'
import {
  activatePaidSubscription,
  claimWebhookEvent,
  creditAffiliateIfReferred,
  updateSubscriptionStatus,
} from '@/lib/billing/webhooks'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const signature = request.headers.get('x-razorpay-signature')
  const eventIdHeader = request.headers.get('x-razorpay-event-id')

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let payload: any
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  try {
    const eventType = String(payload?.event ?? 'unknown')
    const paymentEntity = payload?.payload?.payment?.entity
    const subEntity = payload?.payload?.subscription?.entity
    const fallbackId = `${eventType}:${paymentEntity?.id ?? subEntity?.id ?? Date.now()}`
    const eventId = `rzp:${eventIdHeader || fallbackId}`

    const claimed = await claimWebhookEvent({
      eventId,
      gateway: 'razorpay',
      eventType,
    })
    if (!claimed) {
      return NextResponse.json({ received: true, duplicate: true })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createAdminSupabaseClient() as any

    if (eventType === 'payment.captured' && paymentEntity?.order_id) {
      const orderId = String(paymentEntity.order_id)
      const paymentId = String(paymentEntity.id ?? '')

      const { data: order } = await admin
        .from('razorpay_orders')
        .select('order_id, user_id, plan_tier, interval, amount_paise, currency, status')
        .eq('order_id', orderId)
        .maybeSingle()

      if (order && isValidPaidTier(order.plan_tier) && isValidInterval(order.interval)) {
        const orderCurrency: 'INR' | 'USD' = order.currency === 'USD' ? 'USD' : 'INR'
        const { data: locked } = await admin
          .from('razorpay_orders')
          .update({
            status: 'completed',
            payment_id: paymentId,
            completed_at: new Date().toISOString(),
          })
          .eq('order_id', orderId)
          .eq('status', 'created')
          .select('order_id')

        if (locked && locked.length > 0) {
          await activatePaidSubscription({
            userId: order.user_id,
            gateway: 'razorpay',
            planTier: order.plan_tier,
            interval: order.interval,
            currency: orderCurrency,
            externalOrderId: orderId,
            externalPaymentId: paymentId,
          })

          await creditAffiliateIfReferred({
            userId: order.user_id,
            gateway: 'razorpay',
            eventId,
            grossAmount: Number(order.amount_paise) / 100,
            currency: orderCurrency,
          })
        }
      }
    } else if (
      (eventType === 'subscription.activated' || eventType === 'subscription.charged') &&
      subEntity?.notes
    ) {
      const userId = subEntity.notes.user_id as string | undefined
      const planTier = subEntity.notes.plan_tier
      const interval = subEntity.notes.interval
      if (userId && isValidPaidTier(planTier) && isValidInterval(interval)) {
        const periodEnd = subEntity.current_end ? new Date(Number(subEntity.current_end) * 1000) : null
        await activatePaidSubscription({
          userId,
          gateway: 'razorpay',
          planTier,
          interval,
          currency: 'INR',
          externalSubscriptionId: String(subEntity.id),
          externalPaymentId: paymentEntity?.id ? String(paymentEntity.id) : null,
          periodEnd,
        })

        if (eventType === 'subscription.charged' && paymentEntity?.amount) {
          await creditAffiliateIfReferred({
            userId,
            gateway: 'razorpay',
            eventId,
            grossAmount: Number(paymentEntity.amount) / 100,
            currency: 'INR',
          })
        }
      }
    } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.halted') {
      await updateSubscriptionStatus({
        externalSubscriptionId: subEntity?.id ? String(subEntity.id) : null,
        status: eventType === 'subscription.halted' ? 'halted' : 'canceled',
        downgradeToFree: false,
      })
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Razorpay webhook processing error:', error)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
