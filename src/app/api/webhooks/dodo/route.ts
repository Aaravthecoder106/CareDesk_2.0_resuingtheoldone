import { NextResponse, type NextRequest } from 'next/server'
import { getDodoWebhookClient, isDodoWebhookConfigured } from '@/lib/dodo'
import { isValidInterval, isValidPaidTier } from '@/lib/plans'
import {
  activatePaidSubscription,
  claimWebhookEvent,
  creditAffiliateIfReferred,
  updateSubscriptionStatus,
} from '@/lib/billing/webhooks'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  if (!isDodoWebhookConfigured()) {
    return NextResponse.json({ error: 'Dodo webhook is not configured' }, { status: 503 })
  }

  const rawBody = await request.text()
  const webhookId = request.headers.get('webhook-id') ?? ''
  const webhookSignature = request.headers.get('webhook-signature') ?? ''
  const webhookTimestamp = request.headers.get('webhook-timestamp') ?? ''

  if (!webhookId || !webhookSignature || !webhookTimestamp) {
    return NextResponse.json({ error: 'Missing webhook signature headers' }, { status: 400 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let event: any
  try {
    const verifier = getDodoWebhookClient()
    event = verifier.webhooks.unwrap(rawBody, {
      headers: {
        'webhook-id': webhookId,
        'webhook-signature': webhookSignature,
        'webhook-timestamp': webhookTimestamp,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 })
  }

  try {
    const eventType = String(event?.type ?? 'unknown')
    const claimed = await claimWebhookEvent({
      eventId: `dodo:${webhookId}`,
      gateway: 'dodo_payments',
      eventType,
    })
    if (!claimed) {
      return NextResponse.json({ received: true, duplicate: true })
    }

    const data = event?.data ?? {}
    const metadata = (data.metadata ?? {}) as Record<string, string | undefined>
    const userId = metadata.user_id
    const rawTier = metadata.plan_tier
    const rawInterval = metadata.interval
    const customerId = data.customer?.customer_id as string | undefined
    const subscriptionId = data.subscription_id as string | undefined
    const paymentId = data.payment_id as string | undefined

    if (
      eventType === 'payment.succeeded' ||
      eventType === 'subscription.active' ||
      eventType === 'subscription.renewed'
    ) {
      if (userId && isValidPaidTier(rawTier) && isValidInterval(rawInterval)) {
        const nextBillingDate = data.next_billing_date ? new Date(data.next_billing_date) : null
        await activatePaidSubscription({
          userId,
          gateway: 'dodo_payments',
          planTier: rawTier,
          interval: rawInterval,
          currency: 'USD',
          externalSubscriptionId: subscriptionId ?? null,
          externalPaymentId: paymentId ?? null,
          periodEnd:
            nextBillingDate && !Number.isNaN(nextBillingDate.getTime()) ? nextBillingDate : null,
          customerId: customerId ?? null,
        })

        // Credit affiliate on succeeded/charged payment events (total_amount is in minor units)
        if (eventType === 'payment.succeeded' || eventType === 'subscription.renewed') {
          const minorAmount = Number(data.total_amount ?? data.settlement_amount ?? 0)
          if (Number.isFinite(minorAmount) && minorAmount > 0) {
            await creditAffiliateIfReferred({
              userId,
              gateway: 'dodo_payments',
              eventId: `dodo:${webhookId}`,
              grossAmount: minorAmount / 100,
              currency: 'USD',
            })
          }
        }
      }
    } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.expired') {
      await updateSubscriptionStatus({
        userId,
        externalSubscriptionId: subscriptionId ?? null,
        status: 'canceled',
        downgradeToFree: eventType === 'subscription.expired',
      })
    } else if (eventType === 'subscription.on_hold' || eventType === 'subscription.failed') {
      await updateSubscriptionStatus({
        userId,
        externalSubscriptionId: subscriptionId ?? null,
        status: 'on_hold',
        downgradeToFree: false,
      })
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Dodo webhook processing error:', error)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
