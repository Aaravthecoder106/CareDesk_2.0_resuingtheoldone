import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { deleteReport } from '@/lib/data/reports'
import { logAudit, requestIp } from '@/lib/data/audit'
import { apiLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { reportDeleteSchema } from '@/lib/validations'
import { logger } from '@/lib/logger'

export async function DELETE(req: NextRequest) {
  const start = Date.now()
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)

    const rateLimited = applyRateLimit(req, apiLimiter, user.id)
    if (rateLimited) return rateLimited

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return apiError('No id', 400)

    const parsed = reportDeleteSchema.safeParse({ id })
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid input', 400)
    }

    const ok = await deleteReport(parsed.data.id)
    if (ok) {
      await logAudit({
        actorId: user.id,
        action: 'DELETE',
        table: 'reports',
        recordId: parsed.data.id,
        ip: requestIp(req),
      })
    }

    const durationMs = Date.now() - start
    logger.info({ route: '/api/reports/delete', userId: user.id, reportId: parsed.data.id, ok, durationMs }, 'Report deleted')
    return NextResponse.json({ ok })
  } catch (err) {
    const durationMs = Date.now() - start
    logger.error({
      route: '/api/reports/delete',
      durationMs,
      err: err instanceof Error ? err.message : String(err),
    }, 'Report delete failed')
    return apiError('Delete failed')
  }
}
