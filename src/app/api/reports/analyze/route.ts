import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeReport } from '@/lib/ai/analyze-report'
import { analysisLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { reportIdSchema } from '@/lib/validations'
import { logger } from '@/lib/logger'
import { logAudit, requestIp } from '@/lib/data/audit'
import { checkAndIncrementQuota } from '@/lib/data/subscriptions'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const start = Date.now()
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)
    const userId = user.id

    // Rate limit: 5 re-analyses per 5 min
    const rateLimited = applyRateLimit(req, analysisLimiter, userId)
    if (rateLimited) return rateLimited

    // Pre-flight quota check (no-op when BILLING_ENABLED=false)
    const quota = await checkAndIncrementQuota(userId, 'scan')
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `You have reached your ${quota.limit} lab report scan limit on the ${quota.tier} plan. Upgrade to continue.`,
          code: 'QUOTA_EXCEEDED',
          upgradeUrl: '/pricing',
        },
        { status: 402 }
      )
    }

    const body = await req.json()
    const parsed = reportIdSchema.safeParse(body)
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid input', 400)
    }

    const { reportId } = parsed.data
    const { data: report, error } = await supabase
      .from('reports')
      .select('*')
      .eq('id', reportId)
      .eq('patient_id', userId)
      .single()

    if (error || !report) return apiError('Report not found', 404)

    await logAudit({ actorId: userId, action: 'UPDATE', table: 'reports', recordId: reportId, ip: requestIp(req) })

    await supabase.from('reports').update({ status: 'processing' }).eq('id', reportId)

    const result = await analyzeReport(report.id, report.file_path, report.mime_type || 'application/pdf')

    const durationMs = Date.now() - start
    logger.info({
      route: '/api/reports/analyze',
      userId,
      reportId,
      ok: result.ok,
      durationMs,
    }, 'Report re-analyzed')

    return NextResponse.json(result)
  } catch (err) {
    const durationMs = Date.now() - start
    logger.error({
      route: '/api/reports/analyze',
      durationMs,
      err: err instanceof Error ? err.message : String(err),
    }, 'Report analysis failed')
    return apiError(err instanceof Error ? err.message : 'Analysis failed')
  }
}
