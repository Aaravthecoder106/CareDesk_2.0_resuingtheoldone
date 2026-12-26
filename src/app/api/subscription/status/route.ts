import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getPlanConfig, isBillingEnabled } from '@/lib/plans'
import {
  getSubscriptionDetails,
  getUsageCounters,
  getUserFamilyCount,
  getUserReportCount,
  getUserTierId,
} from '@/lib/data/subscriptions'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const billingEnabled = isBillingEnabled()
    const [tierId, subDetails, reportCount, familyCount] = await Promise.all([
      getUserTierId(user.id),
      getSubscriptionDetails(user.id),
      getUserReportCount(user.id),
      getUserFamilyCount(user.id),
    ])

    const plan = getPlanConfig(tierId)
    const usage = billingEnabled
      ? await getUsageCounters(user.id, tierId)
      : {
          scansUsed: reportCount,
          aiQuestionsUsed: 0,
          scansLimit: -1,
          aiQuestionsLimit: -1,
        }

    return NextResponse.json({
      billingEnabled,
      tier: billingEnabled ? tierId : 'unlimited',
      plan: {
        name: billingEnabled ? plan.name : 'CareDesk Free Beta',
        priceGlobal: billingEnabled ? `$${plan.pricing.GLOBAL_NRI.monthly}/mo` : '$0',
        priceIndia: billingEnabled ? `₹${plan.pricing.IN.monthly}/mo` : '₹0',
        quotas: plan.quotas,
      },
      limits: {
        maxReportsPerMonth: billingEnabled ? plan.quotas.pdf_scans_limit : -1,
        lifetimeCap: billingEnabled ? plan.quotas.pdf_quota_period === 'lifetime' : false,
        maxProfiles: billingEnabled ? plan.quotas.max_patients : -1,
      },
      usage: {
        reports: reportCount,
        familyMembers: familyCount,
        ...usage,
      },
      subscription: {
        status: subDetails.status,
        gateway: subDetails.gateway,
        currentPeriodEnd: subDetails.currentPeriodEnd,
        cancelAtPeriodEnd: subDetails.cancelAtPeriodEnd,
      },
    })
  } catch (error) {
    console.error('Subscription status error:', error)
    return NextResponse.json({ error: 'Failed to get subscription status' }, { status: 500 })
  }
}
