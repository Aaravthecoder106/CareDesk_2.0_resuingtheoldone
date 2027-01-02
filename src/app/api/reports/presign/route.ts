import crypto from 'crypto'
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { uploadLimiter } from '@/lib/rate-limit'
import { applyRateLimit, apiError } from '@/lib/api-helpers'
import { logger } from '@/lib/logger'

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50 MB (Supabase Free bucket max)
const ALLOWED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'])

const presignSchema = z.object({
  fileName: z.string().min(1, 'Missing fileName').max(255),
  fileSize: z
    .number()
    .finite()
    .positive()
    .max(MAX_FILE_SIZE, 'File too large. Maximum is 50 MB.')
    .optional(),
})

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) return apiError('Unauthorized', 401)
    const userId = user.id

    const rateLimited = applyRateLimit(req, uploadLimiter, userId)
    if (rateLimited) return rateLimited

    const parsed = presignSchema.safeParse(await req.json())
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || 'Invalid upload request', 400)
    }

    const { fileName, fileSize } = parsed.data
    const dotIndex = fileName.lastIndexOf('.')
    const ext = dotIndex >= 0 ? fileName.slice(dotIndex + 1).toLowerCase() : ''
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return apiError('Only PDF and image files (JPG, PNG, GIF, WEBP, HEIC) are allowed.', 400)
    }

    const filePath = `${userId}/${Date.now()}-${crypto.randomUUID()}.${ext}`

    const admin = createAdminSupabaseClient()
    const { data, error } = await admin.storage.from('reports').createSignedUploadUrl(filePath)

    if (error) {
      logger.error({ route: '/api/reports/presign', userId, err: error.message }, 'Failed to create signed URL')
      return apiError('Failed to create upload URL. Please try again.', 500)
    }

    logger.info({ route: '/api/reports/presign', userId, filePath, fileSize }, 'Signed URL created')

    return Response.json({
      ok: true,
      uploadUrl: data.signedUrl,
      filePath,
    })
  } catch (err) {
    logger.error(
      { route: '/api/reports/presign', err: err instanceof Error ? err.message : String(err) },
      'Presign failed'
    )
    return apiError('Failed to create upload URL', 500)
  }
}
