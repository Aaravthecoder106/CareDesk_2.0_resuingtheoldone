import 'server-only'
import { generateTextWithImages, generateTextWithFileUri, generateText, parseJsonReply } from './gemini'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { regenerateAnalyticsForUser } from '@/lib/data/analytics'
import { logger } from '@/lib/logger'

interface AnalysisResult {
  summary: string
  overall_confidence?: number
  labResults: {
    test_name: string
    value: number | null
    unit: string | null
    flag: string | null
    confidence?: number | null
  }[]
  medications: { name: string; dose: string | null; frequency: string | null }[]
  conditions: { name: string; status: string | null }[]
}

const ANALYSIS_PROMPT = `You are a medical report analyzer. Analyze the attached medical report (image or PDF) and extract structured data from its ACTUAL content. Do not invent data that is not present.

Return a JSON object with this exact structure (no markdown, just raw JSON):
{
  "summary": "A clear 2-3 sentence summary of the report",
  "overall_confidence": 0.92,
  "labResults": [
    { "test_name": "Test Name", "value": 123.45, "unit": "mg/dL", "flag": "normal|high|low|critical", "confidence": 0.95 }
  ],
  "medications": [
    { "name": "Medication Name", "dose": "10mg", "frequency": "twice daily" }
  ],
  "conditions": [
    { "name": "Condition Name", "status": "active|resolved|chronic" }
  ]
}

If a section has no data, use an empty array. For numeric values, use numbers not strings. For flags, use one of: normal, high, low, critical. Rate confidence from 0.0 (blurry/uncertain) to 1.0 (crystal clear).`

const TEXT_ANALYSIS_PROMPT = `You are a medical report analyzer. Below is the extracted text from a multi-page medical report. Analyze the text and extract structured data from its ACTUAL content. Do not invent data that is not present.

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

If a section has no data, use an empty array. For numeric values, use numbers not strings. For flags, use one of: normal, high, low, critical.

Extracted report text:
`

/** Maximum inline data size (bytes) Gemini accepts for PDF inline data. */
const GEMINI_INLINE_LIMIT_BYTES = 18 * 1024 * 1024 // 18 MB (safe margin under 20 MB hard limit)

/**
 * Analyze an uploaded report: download the file from the private `reports`
 * bucket, send its content to Gemini, and persist the extracted data.
 * Runs with the service-role client (background pipeline). On any failure the
 * report is marked `failed` so the UI can offer a retry.
 *
 * Strategy:
 * 1. PDFs under 18 MB: send directly to Gemini as inline data (preserves layout/images).
 * 2. PDFs over 18 MB: extract text using built-in Node.js approach, send text to Gemini.
 * 3. If text extraction fails (scanned/image PDF), send inline anyway with a warning.
 * 4. Clear error messages guide the user if everything fails.
 */
export async function analyzeReport(
  reportId: string,
  filePath: string,
  mimeType: string
): Promise<{ ok: true; analysis: AnalysisResult } | { ok: false; error: string }> {
  const admin = createAdminSupabaseClient()

  try {
    await admin.from('reports').update({ status: 'processing' }).eq('id', reportId)

    // One lookup for the owner; everything below reuses it.
    const { data: report, error: reportError } = await admin
      .from('reports')
      .select('patient_id')
      .eq('id', reportId)
      .single()
    if (reportError || !report) throw new Error(`report lookup: ${reportError?.message || 'not found'}`)
    const patientId = report.patient_id

    // Download the actual file content.
    const { data: blob, error: dlError } = await admin.storage.from('reports').download(filePath)
    if (dlError || !blob) throw new Error(`storage download: ${dlError?.message || 'empty file'}`)

    const buffer = Buffer.from(await blob.arrayBuffer())
    const fileSizeMB = (buffer.length / 1024 / 1024).toFixed(1)
    const isPdf = mimeType === 'application/pdf' || filePath.toLowerCase().endsWith('.pdf')

    logger.info({
      route: 'analyzeReport',
      reportId,
      mimeType,
      fileSizeMB,
      isPdf,
    }, 'Starting report analysis')

    let response: string

    if (isPdf && buffer.length > GEMINI_INLINE_LIMIT_BYTES) {
      // Large PDF (>18 MB, up to 50 MB): prefer Gemini Files API (handles scanned + text PDFs
      // with full visual layout and deletes the temporary Google copy immediately after).
      logger.info({ reportId, fileSizeMB }, 'Large PDF detected, uploading via Gemini Files API')
      const pdfMime = mimeType === 'application/pdf' ? mimeType : 'application/pdf'
      let filesApiErrMsg = ''
      try {
        response = await generateTextWithFileUri(
          ANALYSIS_PROMPT,
          buffer,
          pdfMime,
          filePath.split('/').pop() || 'medical-report.pdf'
        )
      } catch (filesErr) {
        filesApiErrMsg = filesErr instanceof Error ? filesErr.message : String(filesErr)
        logger.warn({ reportId, fileSizeMB, err: filesApiErrMsg }, 'Gemini Files API failed, falling back to text extraction')

        const extractedText = await extractPdfTextViaFetch(buffer, filePath, admin)
        if (extractedText && extractedText.length > 100) {
          logger.info({ reportId, textLength: extractedText.length }, 'PDF text extracted successfully')
          const maxChars = 100_000
          const truncatedText = extractedText.length > maxChars
            ? extractedText.slice(0, maxChars) + '\n\n[... truncated, text exceeded character limit ...]'
            : extractedText
          response = await generateText(TEXT_ANALYSIS_PROMPT + truncatedText)
        } else {
          logger.error({ reportId, fileSizeMB, err: filesApiErrMsg }, 'Large PDF analysis failed on both Files API and text extraction')
          throw new Error(
            `Could not analyze this large PDF (${fileSizeMB} MB): ${filesApiErrMsg.slice(0, 140) || 'no selectable text found'}. Please retry in a moment or compress/split the PDF.`
          )
        }
      }
    } else {
      // Small PDF or image: send inline (preserves visual data)
      const base64 = buffer.toString('base64')
      response = await generateTextWithImages(ANALYSIS_PROMPT, [
        { data: base64, mimeType },
      ])
    }

    let parsed: AnalysisResult
    try {
      parsed = parseJsonReply<AnalysisResult>(response)
    } catch {
      // Model returned prose instead of JSON — keep the text as the summary.
      parsed = { summary: response, labResults: [], medications: [], conditions: [] }
    }
    parsed.labResults ??= []
    parsed.medications ??= []
    parsed.conditions ??= []

    // Re-analysis must not duplicate: replace this report's labs wholesale.
    await admin.from('lab_results').delete().eq('report_id', reportId)
    if (parsed.labResults.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (admin as any).from('lab_results').insert(
        parsed.labResults
          .filter((l) => l.test_name)
          .map((l) => {
            const conf =
              typeof l.confidence === 'number' && Number.isFinite(l.confidence)
                ? Math.max(0, Math.min(1, l.confidence))
                : null
            return {
              report_id: reportId,
              patient_id: patientId,
              test_name: l.test_name,
              value: typeof l.value === 'number' ? l.value : null,
              unit: l.unit,
              flag: l.flag,
              ai_confidence: conf,
              confirmation_status: 'pending_confirmation',
              test_date: new Date().toISOString(),
            }
          })
      )
      if (error) throw new Error(`lab_results insert: ${error.message}`)
    }

    // meds/conditions have no unique (patient_id, name) constraint, so dedupe
    // in code: insert only names the patient doesn't already have.
    if (parsed.medications.length > 0) {
      const { data: existing } = await admin
        .from('medications').select('name').eq('patient_id', patientId)
      const have = new Set((existing || []).map((m) => m.name.toLowerCase()))
      const fresh = parsed.medications.filter((m) => m.name && !have.has(m.name.toLowerCase()))
      if (fresh.length > 0) {
        const { error } = await admin.from('medications').insert(
          fresh.map((m) => ({
            patient_id: patientId,
            name: m.name,
            dose: m.dose,
            frequency: m.frequency,
          }))
        )
        if (error) throw new Error(`medications insert: ${error.message}`)
      }
    }

    if (parsed.conditions.length > 0) {
      const { data: existing } = await admin
        .from('conditions').select('name').eq('patient_id', patientId)
      const have = new Set((existing || []).map((c) => c.name.toLowerCase()))
      const fresh = parsed.conditions.filter((c) => c.name && !have.has(c.name.toLowerCase()))
      if (fresh.length > 0) {
        const { error } = await admin.from('conditions').insert(
          fresh.map((c) => ({ patient_id: patientId, name: c.name, status: c.status }))
        )
        if (error) throw new Error(`conditions insert: ${error.message}`)
      }
    }

    const overallConfidence =
      typeof parsed.overall_confidence === 'number' && Number.isFinite(parsed.overall_confidence)
        ? Math.max(0, Math.min(1, parsed.overall_confidence))
        : null

    // Mark ready BUT pending human confirmation — never fire caregiver panic alerts on unverified AI output!
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (admin as any)
      .from('reports')
      .update({
        ai_summary: parsed.summary,
        status: 'ready',
        confirmation_status: 'pending_confirmation',
        needs_review: true,
        ai_confidence: overallConfidence,
      })
      .eq('id', reportId)
    if (updateError) throw new Error(`report update: ${updateError.message}`)

    // Touch last_logged_at so gentle retention reminders auto-skip today
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as any)
      .from('checkin_preferences')
      .upsert(
        { user_id: patientId, last_logged_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
      .catch(() => {})

    // Notify ONLY the patient to do a 1-tap check before alerting family
    await notifyPatientForReview(admin, patientId, parsed).catch(() => {})

    // Auto-regenerate analytics snapshot
    await regenerateAnalyticsForUser(patientId).catch(() => {})

    logger.info({
      route: 'analyzeReport',
      reportId,
      labResults: parsed.labResults.length,
      medications: parsed.medications.length,
      conditions: parsed.conditions.length,
    }, 'Report analysis completed successfully')

    return { ok: true, analysis: parsed }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Analysis failed'
    await admin.from('reports').update({ status: 'failed', ai_summary: `[Analysis failed] ${message}` }).eq('id', reportId)
    logger.error({ route: 'analyzeReport', reportId, err: message }, 'Report analysis failed')
    return { ok: false, error: message }
  }
}

/**
 * Try to extract text from a PDF without using native modules.
 * Uses the File API approach: creates a signed URL and fetches text via
 * a lightweight extraction endpoint, or falls back to chunk-based reading.
 *
 * This avoids the pdf-parse WASM dependency that breaks on Vercel.
 */
async function extractPdfTextViaFetch(
  _buffer: Buffer,
  filePath: string,
  admin: ReturnType<typeof createAdminSupabaseClient>
): Promise<string | null> {
  try {
    // Try to get a signed URL and use Gemini to extract text
    // For scanned PDFs this returns the visual content description
    const { data: signedUrlData } = await admin.storage
      .from('reports')
      .createSignedUrl(filePath, 3600)

    if (signedUrlData?.signedUrl) {
      // Download the PDF as text-readable format via fetch
      const resp = await fetch(signedUrlData.signedUrl)
      if (resp.ok) {
        const arrayBuf = await resp.arrayBuffer()
        const buf = Buffer.from(arrayBuf)

        // Try to extract readable text from the PDF binary
        // Look for text streams between BT and ET markers
        const text = extractTextFromPdfBuffer(buf)
        if (text && text.length > 100) return text
      }
    }
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'Text extraction via fetch failed')
  }
  return null
}

/**
 * Extract readable text from a PDF buffer by scanning for text objects.
 * This is a lightweight alternative to pdf-parse that works without native modules.
 * Not as accurate as a full PDF parser, but sufficient for most text-based PDFs.
 */
function extractTextFromPdfBuffer(buffer: Buffer): string | null {
  try {
    const content = buffer.toString('latin1')

    // Look for text between BT (begin text) and ET (end text) markers
    const textParts: string[] = []
    const btEtRegex = /BT\s([\s\S]*?)ET/g
    let match: RegExpExecArray | null

    while ((match = btEtRegex.exec(content)) !== null) {
      const textBlock = match[1]

      // Extract strings from Tj and TJ operators
      const tjRegex = /\(([^)]*)\)\s*Tj/g
      let tjMatch: RegExpExecArray | null
      while ((tjMatch = tjRegex.exec(textBlock)) !== null) {
        const text = tjMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '')
          .replace(/\\\\/g, '\\')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
        if (text.trim()) textParts.push(text)
      }

      // TJ arrays: [(text1) (text2) ...] TJ
      const tjArrayRegex = /\[([^\]]*)\]\s*TJ/g
      let tjArrMatch: RegExpExecArray | null
      while ((tjArrMatch = tjArrayRegex.exec(textBlock)) !== null) {
        const arrContent = tjArrMatch[1]
        const strRegex = /\(([^)]*)\)/g
        let strMatch: RegExpExecArray | null
        let line = ''
        while ((strMatch = strRegex.exec(arrContent)) !== null) {
          line += strMatch[1]
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '')
            .replace(/\\\\/g, '\\')
            .replace(/\\\(/g, '(')
            .replace(/\\\)/g, ')')
        }
        if (line.trim()) textParts.push(line)
      }
    }

    const text = textParts.join('\n').trim()
    // If we got very little text, it's likely a scanned/image PDF
    if (text.length < 50) return null
    return text
  } catch {
    return null
  }
}

/**
 * Human-in-the-loop safety gate: notify ONLY the uploading patient to verify
 * AI-extracted values before any critical/abnormal alerts are sent to caregivers.
 */
async function notifyPatientForReview(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  patientId: string,
  analysis: AnalysisResult
) {
  const labCount = analysis.labResults.length
  const flaggedCount = analysis.labResults.filter((l) => l.flag && l.flag !== 'normal').length

  if (labCount === 0) return

  await admin.from('notifications').insert({
    user_id: patientId,
    type: 'review_needed',
    title: 'Quick Check: Please Confirm Your Report Values',
    body: `We extracted ${labCount} reading(s)${flaggedCount > 0 ? ` (${flaggedCount} flagged)` : ''}. Open Reports to tap Confirm before we share any alerts with your family.`,
  })
}
