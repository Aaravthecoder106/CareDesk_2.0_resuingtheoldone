import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { generateTextWithImages } from '@/lib/ai/gemini'
import { publicAnalyzeLimiter } from '@/lib/rate-limit'
import { applyRateLimit } from '@/lib/api-helpers'
import { logger } from '@/lib/logger'
import crypto from 'crypto'

const MAX_FILE_SIZE = 25 * 1024 * 1024 // 25 MB guest preview limit
const MAX_REQUEST_BYTES = 27 * 1024 * 1024 // 27 MB incl. multipart overhead
const MAX_CHUNK_BYTES = 6 * 1024 * 1024 // 6 MB per chunk incl. overhead
const STALE_UPLOAD_TTL_MS = 2 * 60 * 60 * 1000 // 2 hours
const GUEST_ID = '__guest__'
const SAFE_UPLOAD_ID = /^[a-zA-Z0-9_-]{8,80}$/

/**
 * Best-effort sweep removing abandoned partial chunk uploads older than 2 hours
 * so interrupted guest uploads never accumulate indefinitely in storage.
 */
async function cleanupStaleGuestUploads(admin: ReturnType<typeof createAdminSupabaseClient>) {
  const root = `${GUEST_ID}/_uploads`
  const { data: folders, error } = await admin.storage.from('reports').list(root, { limit: 25 })
  if (error || !folders || folders.length === 0) return

  const cutoff = Date.now() - STALE_UPLOAD_TTL_MS
  for (const folder of folders) {
    if (!folder.name || !SAFE_UPLOAD_ID.test(folder.name)) continue
    const prefix = `${root}/${folder.name}`
    const { data: files } = await admin.storage.from('reports').list(prefix, { limit: 20 })
    if (!files || files.length === 0) continue

    const isStale = files.every((f) => {
      const ts = Date.parse(f.updated_at || f.created_at || '')
      return !Number.isNaN(ts) && ts < cutoff
    })
    if (isStale) {
      await admin.storage.from('reports').remove(files.map((f) => `${prefix}/${f.name}`)).catch(() => {})
    }
  }
}

/**
 * Chunked guest uploads: hosts like Vercel cap request bodies at ~4.5 MB, so
 * the client (landing page) sends files above ~3 MB as sequential slices with
 * X-File-Index / X-File-Total / X-Upload-Id headers; they are assembled from
 * durable storage on the final chunk and cleaned up immediately afterward.
 */

async function readAssembledChunkedUpload(admin: ReturnType<typeof createAdminSupabaseClient>, uploadId: string, totalChunks: number): Promise<Buffer | null> {
  const prefix = `${GUEST_ID}/_uploads/${uploadId}/`
  const { data: objects, error } = await admin.storage.from('reports').list(prefix)
  if (error || !objects) return null

  const chunkFiles = objects
    .filter((obj) => obj.name.startsWith('chunk-'))
    .sort((a, b) => Number(a.name.replace(/^chunk-|\.bin$/g, '')) - Number(b.name.replace(/^chunk-|\.bin$/g, '')))

  if (chunkFiles.length !== totalChunks) return null

  const chunkPaths = chunkFiles.map((obj) => `${prefix}${obj.name}`)
  const chunks: Buffer[] = []
  let totalBytes = 0
  for (const path of chunkPaths) {
    const { data: file, error: downloadError } = await admin.storage.from('reports').download(path)
    if (downloadError || !file) return null
    const buf = Buffer.from(await file.arrayBuffer())
    totalBytes += buf.length
    if (totalBytes > MAX_FILE_SIZE) {
      await admin.storage.from('reports').remove(chunkPaths).catch(() => {})
      return null
    }
    chunks.push(buf)
  }

  // Clean up temporary chunk files after successful reassembly
  await admin.storage.from('reports').remove(chunkPaths).catch(() => {})

  return Buffer.concat(chunks)
}

const TEASER_PROMPT = `You are a medical report analyzer. Analyze the attached medical report and extract structured data.

Return a JSON object with this exact structure (no markdown, just raw JSON):
{
  "summary": "A clear 2-3 sentence summary of the report",
  "labResults": [
    { "test_name": "Test Name", "value": 123.45, "unit": "mg/dL", "flag": "normal|high|low|critical" }
  ],
  "medications": [
    { "name": "Medication Name", "dose": "10mg", "frequency": "twice daily" }
  ],
  "conditions": [
    { "name": "Condition Name", "status": "active|resolved|chronic" }
  ]
}

If a section has no data, use an empty array. For numeric values, use numbers not strings. For flags, use one of: normal, high, low, critical.`

/**
 * POST /api/public/analyze
 * Public endpoint — no auth required. Accepts a file upload, runs AI analysis,
 * stores everything under a guest ID, and returns a preview token.
 *
 * This powers the "try before you sign up" flow on the landing page.
 */
export async function POST(req: NextRequest) {
  const start = Date.now()
  try {
    // Strict IP-based rate limiting on unauthenticated AI/storage endpoint
    const rateLimited = applyRateLimit(req, publicAnalyzeLimiter, null)
    if (rateLimited) return rateLimited

    const contentType = req.headers.get('content-type') || ''

    // Only accept FormData uploads for the public route (simpler, no presign needed)
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json({ error: 'Send a file as multipart/form-data' }, { status: 400 })
    }

    // Guard body size before buffering multipart data into memory
    const contentLength = Number(req.headers.get('content-length') || '0')
    const headerChunkTotal = Number(req.headers.get('x-file-total') ?? '1')
    const maxAllowedBytes = headerChunkTotal > 1 ? MAX_CHUNK_BYTES : MAX_REQUEST_BYTES
    if (Number.isFinite(contentLength) && contentLength > maxAllowedBytes) {
      return NextResponse.json({ error: 'Upload payload too large.' }, { status: 413 })
    }

    // A Request body can only be consumed once — read the FormData exactly
    // once here and reuse it for both chunk assembly and the normal flow.
    // Reading it a second time threw "Body is unusable: Body has already
    // been read" on every chunked (file > 3 MB) upload.
    const formData = await req.formData()

    // ── Chunk assembly (files > 3 MB upload in pieces) ──────────────────
    // The client sends X-File-Index / X-File-Total / X-Upload-Id headers;
    // the final chunk (index === total - 1) continues into the normal flow.
    const chunkIndex = Number(req.headers.get('x-file-index') ?? '0')
    const chunkTotal = Number(req.headers.get('x-file-total') ?? '1')
    const uploadId = req.headers.get('x-upload-id')

    if (chunkTotal > 1) {
      if (
        !uploadId ||
        !SAFE_UPLOAD_ID.test(uploadId) ||
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(chunkTotal) ||
        chunkTotal > 10 ||
        chunkIndex < 0 ||
        chunkIndex >= chunkTotal
      ) {
        return NextResponse.json({ error: 'Invalid chunked upload headers' }, { status: 400 })
      }

      const chunk = formData.get('file') as File | null
      if (!chunk) return NextResponse.json({ error: 'No chunk provided' }, { status: 400 })

      if (chunk.size > MAX_CHUNK_BYTES) {
        return NextResponse.json({ error: 'Chunk too large.' }, { status: 413 })
      }

      // Persist the slice to durable storage. Serverless instances are not
      // sticky, so an in-memory map would lose chunks that land on a
      // different instance mid-upload.
      const admin = createAdminSupabaseClient()
      const chunkPath = `${GUEST_ID}/_uploads/${uploadId}/chunk-${chunkIndex}.bin`
      const { error: chunkUploadError } = await admin.storage
        .from('reports')
        .upload(chunkPath, chunk, { contentType: chunk.type || 'application/octet-stream', upsert: true })

      if (chunkUploadError) {
        logger.error({ route: '/api/public/analyze', step: 'chunk-store', uploadId, chunkIndex, err: chunkUploadError.message }, 'Chunk persistence failed')
        return NextResponse.json({ error: 'Chunked upload incomplete — please retry' }, { status: 400 })
      }

      // More chunks coming — acknowledge and opportunistically purge stale partials.
      if (chunkIndex < chunkTotal - 1) {
        if (chunkIndex === 0) {
          void cleanupStaleGuestUploads(admin).catch(() => {})
        }
        return NextResponse.json({ ok: true, received: chunkIndex + 1, of: chunkTotal })
      }

      // Final chunk: fetch all stored chunk files and reassemble into a single File-like object.
      const assembled = await readAssembledChunkedUpload(admin, uploadId, chunkTotal)
      if (!assembled) {
        return NextResponse.json({ error: 'Chunked upload incomplete — please retry' }, { status: 400 })
      }

      const fileName = formData.get('fileName') as string | null
      const receivedMime = formData.get('mimeType') as string | null
      const assembledBytes = new Uint8Array(assembled)
      const reassembledFile = new File([assembledBytes], fileName || 'report', {
        type: receivedMime || 'application/octet-stream',
      })
      ;(req as NextRequest & { _reassembledFile?: File })._reassembledFile = reassembledFile
    }

    // Quick health-check: return generic message without leaking env var names
    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'placeholder') {
      logger.error({ route: '/api/public/analyze' }, 'GEMINI_API_KEY missing or placeholder')
      return NextResponse.json({ error: 'Analysis service temporarily unavailable.' }, { status: 503 })
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY === 'placeholder') {
      logger.error({ route: '/api/public/analyze' }, 'SUPABASE_SERVICE_ROLE_KEY missing or placeholder')
      return NextResponse.json({ error: 'Analysis service temporarily unavailable.' }, { status: 503 })
    }

    const file = (req as NextRequest & { _reassembledFile?: File })._reassembledFile
      ?? (formData.get('file') as File | null)
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `File too large. Maximum is 25 MB.` }, { status: 400 })
    }

    // Validate file type
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'].includes(ext)
    const isPdf = ext === 'pdf'
    if (!isImage && !isPdf) {
      return NextResponse.json({ error: 'Only PDF and image files are accepted.' }, { status: 400 })
    }

    const admin = createAdminSupabaseClient()

    // Generate a preview token
    const token = crypto.randomBytes(32).toString('hex')
    const mimeType = file.type || (isPdf ? 'application/pdf' : `image/${ext}`)

    // Try to upload file to guest storage (best-effort — preview works without it)
    const filePath = `${GUEST_ID}/${token}.${ext}`
    let storageOk = false
    try {
      const { error: uploadError } = await admin.storage
        .from('reports')
        .upload(filePath, file, { contentType: mimeType, upsert: false })
      if (uploadError) {
        logger.warn({ route: '/api/public/analyze', step: 'storage', err: uploadError.message }, 'Guest file upload failed (non-fatal)')
      } else {
        storageOk = true
      }
    } catch (e) {
      logger.warn({ route: '/api/public/analyze', step: 'storage', err: e instanceof Error ? e.message : String(e) }, 'Storage error (non-fatal)')
    }

    // Run AI analysis
    logger.info({ route: '/api/public/analyze', fileName: file.name, fileSizeMB: (file.size / 1024 / 1024).toFixed(1), mimeType }, 'Starting guest analysis')

    const buffer = Buffer.from(await file.arrayBuffer())
    const base64 = buffer.toString('base64')

    let response: string
    try {
      response = await generateTextWithImages(TEASER_PROMPT, [
        { data: base64, mimeType },
      ])
    } catch (aiErr) {
      const msg = aiErr instanceof Error ? aiErr.message : String(aiErr)
      logger.error({ route: '/api/public/analyze', step: 'ai', err: msg }, 'AI analysis failed')
      return NextResponse.json({ error: 'AI analysis failed. Please try again shortly.' }, { status: 500 })
    }

    // Parse the AI response
    let analysis: {
      summary: string
      labResults: { test_name: string; value: number | null; unit: string | null; flag: string | null }[]
      medications: { name: string; dose: string | null; frequency: string | null }[]
      conditions: { name: string; status: string | null }[]
    }

    try {
      // Strip markdown code fences if present
      const cleaned = response.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
      analysis = JSON.parse(cleaned)
    } catch {
      analysis = { summary: response, labResults: [], medications: [], conditions: [] }
    }

    analysis.labResults ??= []
    analysis.medications ??= []
    analysis.conditions ??= []

    // Store the preview result (best-effort — if table is missing, still return token via query param)
    let dbOk = false
    try {
      const { error: insertError } = await admin.from('preview_tokens').insert({
        token,
        file_path: storageOk ? filePath : '',
        mime_type: mimeType,
        file_name: file.name,
        summary: analysis.summary,
        lab_results: analysis.labResults,
        medications: analysis.medications,
        conditions: analysis.conditions,
      })
      if (insertError) {
        if (insertError.code === '42P01') {
          logger.error({ route: '/api/public/analyze', step: 'db-insert' }, 'preview_tokens table missing')
          return NextResponse.json({ error: 'Preview storage temporarily unavailable.' }, { status: 500 })
        }
        logger.error({ route: '/api/public/analyze', step: 'db-insert', err: insertError.message }, 'Preview token insert failed')
      } else {
        dbOk = true
      }
    } catch (e) {
      logger.warn({ route: '/api/public/analyze', step: 'db-insert', err: e instanceof Error ? e.message : String(e) }, 'DB insert error (non-fatal)')
    }

    const durationMs = Date.now() - start

    if (dbOk) {
      logger.info({ route: '/api/public/analyze', token, labResults: analysis.labResults.length, durationMs }, 'Guest analysis completed')
      return NextResponse.json({ token })
    }

    // Fallback: return analysis inline if DB storage failed
    logger.warn({ route: '/api/public/analyze', durationMs, dbOk, storageOk }, 'DB storage unavailable, returning analysis inline')
    return NextResponse.json({
      token: null,
      inline: true,
      summary: analysis.summary,
      labResults: analysis.labResults,
      medications: analysis.medications,
      conditions: analysis.conditions,
      fileName: file.name,
    })
  } catch (err) {
    const durationMs = Date.now() - start
    const msg = err instanceof Error ? err.message : String(err)
    logger.error({ route: '/api/public/analyze', durationMs, err: msg }, 'Guest analysis failed')
    return NextResponse.json({ error: 'Analysis failed. Please try again.' }, { status: 500 })
  }
}
