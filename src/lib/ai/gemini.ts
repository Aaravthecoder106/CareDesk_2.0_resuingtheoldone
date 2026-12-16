import 'server-only'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { env } from '@/env'

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)

const PRIMARY_MODEL = 'gemini-3.5-flash-lite'
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-flash-lite-latest']
const PER_MODEL_TIMEOUT_MS = 20_000

export function getGeminiModel(model: string = PRIMARY_MODEL) {
  return genAI.getGenerativeModel({ model })
}

type Part =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } }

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

/**
 * Generate with the primary model, falling back across active models with a per-call timeout.
 */
async function generate(parts: Part[]): Promise<string> {
  const models = [PRIMARY_MODEL, ...FALLBACK_MODELS]
  let lastError: unknown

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
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError || 'Gemini generation failed'))
}

export async function generateText(prompt: string): Promise<string> {
  return generate([{ text: prompt }])
}

/** Prompt + inline files (images or PDFs) in one request. */
export async function generateTextWithImages(
  prompt: string,
  images: { data: string; mimeType: string }[]
): Promise<string> {
  return generate([
    { text: prompt },
    ...images.map((img) => ({
      inlineData: { data: img.data, mimeType: img.mimeType },
    })),
  ])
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
  // Some models prepend prose; grab the outermost JSON object if needed.
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  return JSON.parse(jsonText) as T
}
