import 'server-only'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { env } from '@/env'
import { logger } from '@/lib/logger'

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)

const PRIMARY_MODEL = 'gemini-3.5-flash-lite'
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-flash-lite-latest']
const PER_MODEL_TIMEOUT_MS = 20_000
const LARGE_FILE_TIMEOUT_MS = 50_000

const DEFAULT_CF_TEXT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const DEFAULT_CF_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct'
const DEFAULT_GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']
const DEFAULT_OPENROUTER_MODEL = 'openrouter/free'

export function getGeminiModel(model: string = PRIMARY_MODEL) {
  return genAI.getGenerativeModel({ model })
}

type InlineImage = { data: string; mimeType: string }
type Part =
  | { text: string }
  | { inlineData: InlineImage }
  | { fileData: { mimeType: string; fileUri: string } }

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function isConfiguredEnv(value: string | undefined): value is string {
  return !!value && value.trim().length > 0 && value.trim() !== 'placeholder'
}

/**
 * Fallback 1: Cloudflare Workers AI (No credit card, 10,000 free Neurons/day).
 * Supports both text and raster image vision models.
 */
async function callCloudflareWorkersAI(prompt: string, images?: InlineImage[]): Promise<string> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim()
  if (!isConfiguredEnv(accountId) || !isConfiguredEnv(token)) {
    throw new Error('Cloudflare Workers AI not configured')
  }

  const rasterImages = (images ?? []).filter((i) => i.mimeType.startsWith('image/'))
  if (images && images.length > 0 && rasterImages.length === 0) {
    throw new Error('Cloudflare vision fallback supports image files only (skipping PDF)')
  }

  const model =
    rasterImages.length > 0
      ? process.env.CLOUDFLARE_VISION_MODEL?.trim() || DEFAULT_CF_VISION_MODEL
      : process.env.CLOUDFLARE_TEXT_MODEL?.trim() || DEFAULT_CF_TEXT_MODEL

  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`

  const body =
    rasterImages.length > 0
      ? {
          prompt,
          image: Array.from(Buffer.from(rasterImages[0].data, 'base64')),
          max_tokens: 1500,
        }
      : {
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 1800,
          temperature: 0.2,
        }

  const res = await withTimeout(
    fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    PER_MODEL_TIMEOUT_MS,
    `cloudflare:${model}`
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Cloudflare AI HTTP ${res.status}: ${errText.slice(0, 160)}`)
  }

  const json = (await res.json()) as {
    success?: boolean
    result?: { response?: string; choices?: { message?: { content?: string } }[] }
  }
  const text = json.result?.response ?? json.result?.choices?.[0]?.message?.content ?? ''
  if (!text.trim()) throw new Error('Cloudflare AI returned empty response')
  return text
}

/**
 * Fallback 2: Groq OpenAI-compatible API (No credit card, fast free text tier).
 */
async function callGroq(prompt: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim()
  if (!isConfiguredEnv(apiKey)) {
    throw new Error('Groq not configured')
  }

  const customModel = process.env.GROQ_MODEL?.trim()
  const models = customModel ? [customModel, ...DEFAULT_GROQ_MODELS] : DEFAULT_GROQ_MODELS
  let lastErr: unknown

  for (const model of models) {
    try {
      const res = await withTimeout(
        fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2,
            max_tokens: 1800,
          }),
        }),
        PER_MODEL_TIMEOUT_MS,
        `groq:${model}`
      )

      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 160)}`)
      }

      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[]
      }
      const text = json.choices?.[0]?.message?.content ?? ''
      if (!text.trim()) throw new Error('Groq returned empty response')
      return text
    } catch (err) {
      lastErr = err
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Groq generation failed')
}

/**
 * Fallback 3: OpenRouter free router (No credit card, supports text + image URL data URIs).
 */
async function callOpenRouter(prompt: string, images?: InlineImage[]): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim()
  if (!isConfiguredEnv(apiKey)) {
    throw new Error('OpenRouter not configured')
  }

  const rasterImages = (images ?? []).filter((i) => i.mimeType.startsWith('image/'))
  if (images && images.length > 0 && rasterImages.length === 0) {
    throw new Error('OpenRouter free fallback supports image files only (skipping PDF)')
  }

  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL
  const content =
    rasterImages.length > 0
      ? [
          { type: 'text', text: prompt },
          ...rasterImages.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` },
          })),
        ]
      : prompt

  const res = await withTimeout(
    fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.APP_URL || 'https://www.caredesk.site',
        'X-Title': 'CareDesk',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content }],
        max_tokens: 1800,
      }),
    }),
    PER_MODEL_TIMEOUT_MS,
    `openrouter:${model}`
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`OpenRouter HTTP ${res.status}: ${errText.slice(0, 160)}`)
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const text = json.choices?.[0]?.message?.content ?? ''
  if (!text.trim()) throw new Error('OpenRouter returned empty response')
  return text
}

/**
 * Primary Gemini chain followed automatically by zero-card fallback providers on 429/error:
 * Gemini -> Cloudflare Workers AI -> Groq (text only) -> OpenRouter (:free).
 */
async function generate(parts: Part[], prompt: string, images?: InlineImage[]): Promise<string> {
  const models = [PRIMARY_MODEL, ...FALLBACK_MODELS]
  let lastError: unknown

  // 1. Primary: Google Gemini models
  if (isConfiguredEnv(env.GEMINI_API_KEY)) {
    for (const modelName of models) {
      try {
        const result = await withTimeout(
          getGeminiModel(modelName).generateContent(parts),
          PER_MODEL_TIMEOUT_MS,
          modelName
        )
        return result.response.text()
      } catch (err) {
        lastError = err
        logger.warn(
          { provider: 'gemini', model: modelName, err: err instanceof Error ? err.message : String(err) },
          'Gemini call failed, trying next model/provider'
        )
      }
    }
  }

  const isMultimodal = !!images && images.length > 0

  // 2. Fallback 1: Cloudflare Workers AI (10K free Neurons/day, text & image)
  if (isConfiguredEnv(process.env.CLOUDFLARE_ACCOUNT_ID) && isConfiguredEnv(process.env.CLOUDFLARE_API_TOKEN)) {
    try {
      const text = await callCloudflareWorkersAI(prompt, images)
      logger.info({ provider: 'cloudflare', isMultimodal }, 'Served response via Cloudflare Workers AI fallback')
      return text
    } catch (err) {
      lastError = err
      logger.warn(
        { provider: 'cloudflare', err: err instanceof Error ? err.message : String(err) },
        'Cloudflare fallback failed'
      )
    }
  }

  // 3. Fallback 2: Groq free tier (text-only blazing fast)
  if (!isMultimodal && isConfiguredEnv(process.env.GROQ_API_KEY)) {
    try {
      const text = await callGroq(prompt)
      logger.info({ provider: 'groq' }, 'Served response via Groq fallback')
      return text
    } catch (err) {
      lastError = err
      logger.warn(
        { provider: 'groq', err: err instanceof Error ? err.message : String(err) },
        'Groq fallback failed'
      )
    }
  }

  // 4. Fallback 3: OpenRouter free router (text & image)
  if (isConfiguredEnv(process.env.OPENROUTER_API_KEY)) {
    try {
      const text = await callOpenRouter(prompt, images)
      logger.info({ provider: 'openrouter', isMultimodal }, 'Served response via OpenRouter fallback')
      return text
    } catch (err) {
      lastError = err
      logger.warn(
        { provider: 'openrouter', err: err instanceof Error ? err.message : String(err) },
        'OpenRouter fallback failed'
      )
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError || 'All AI providers failed'))
}

export async function generateText(prompt: string): Promise<string> {
  return generate([{ text: prompt }], prompt)
}

/** Prompt + inline files (images or PDFs under ~18 MB) in one request. */
export async function generateTextWithImages(
  prompt: string,
  images: InlineImage[]
): Promise<string> {
  return generate(
    [
      { text: prompt },
      ...images.map((img) => ({
        inlineData: { data: img.data, mimeType: img.mimeType },
      })),
    ],
    prompt,
    images
  )
}

/**
 * Upload a large PDF/image (18 MB – 50 MB+) via the Gemini Files API, run
 * multimodal analysis with `fileData.fileUri`, and delete the remote file
 * immediately afterward in `finally` for medical-data privacy.
 */
export async function generateTextWithFileUri(
  prompt: string,
  fileBuffer: Buffer,
  mimeType: string,
  displayName = 'medical-report'
): Promise<string> {
  const apiKey = env.GEMINI_API_KEY
  if (!isConfiguredEnv(apiKey)) {
    throw new Error('Gemini API key is not configured for large PDF analysis')
  }

  const boundary = `cd_${Date.now()}_${Math.random().toString(16).slice(2)}`
  const safeName = displayName.replace(/[^\w.\- ]/g, '_').slice(0, 80) || 'medical-report'
  const metaPart = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify({ file: { displayName: safeName } })}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  )
  const closingPart = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8')
  const body = new Uint8Array(Buffer.concat([metaPart, fileBuffer, closingPart]))

  const uploadRes = await withTimeout(
    fetch('https://generativelanguage.googleapis.com/upload/v1beta/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'X-Goog-Upload-Protocol': 'multipart',
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }),
    LARGE_FILE_TIMEOUT_MS,
    'gemini-files-upload'
  )

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '')
    throw new Error(`Gemini Files upload HTTP ${uploadRes.status}: ${errText.slice(0, 200)}`)
  }

  const uploadJson = (await uploadRes.json()) as {
    file?: { name?: string; uri?: string; mimeType?: string; state?: string }
  }
  const uploaded = uploadJson.file
  if (!uploaded?.name || !uploaded?.uri) {
    throw new Error('Gemini Files upload did not return file metadata')
  }

  const fileName = uploaded.name
  const fileUri = uploaded.uri
  const effectiveMime = uploaded.mimeType || mimeType
  let state = uploaded.state

  try {
    // Poll briefly if Gemini is still indexing a large multi-page PDF
    for (let attempt = 0; state === 'PROCESSING' && attempt < 12; attempt++) {
      await new Promise((r) => setTimeout(r, 2000))
      const statusRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}`, {
        headers: { 'x-goog-api-key': apiKey },
      })
      if (!statusRes.ok) break
      const statusJson = (await statusRes.json()) as { state?: string }
      state = statusJson.state
    }

    if (state === 'FAILED') {
      throw new Error('Gemini failed to process the uploaded PDF file')
    }

    const parts: Part[] = [
      { text: prompt },
      { fileData: { mimeType: effectiveMime, fileUri } },
    ]

    const models = [PRIMARY_MODEL, ...FALLBACK_MODELS]
    let lastError: unknown
    for (const modelName of models) {
      try {
        const result = await withTimeout(
          getGeminiModel(modelName).generateContent(parts),
          LARGE_FILE_TIMEOUT_MS,
          `fileUri:${modelName}`
        )
        return result.response.text()
      } catch (err) {
        lastError = err
        logger.warn(
          { provider: 'gemini-files', model: modelName, err: err instanceof Error ? err.message : String(err) },
          'Gemini Files API generateContent failed, trying next model'
        )
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(String(lastError || 'Gemini Files API analysis failed'))
  } finally {
    // Delete patient file from Google servers immediately after analysis (DPDP privacy hygiene)
    await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}`, {
      method: 'DELETE',
      headers: { 'x-goog-api-key': apiKey },
    }).catch(() => {})
  }
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2' })
  const result = await model.embedContent(text)
  return result.embedding.values
}

/** Strip markdown fences and parse the model's JSON reply. Throws on garbage. */
export function parseJsonReply<T>(response: string): T {
  const cleaned = response
    .replace(/```json\n?/g, '')
    .replace(/```\n?/g, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  return JSON.parse(jsonText) as T
}
