import 'server-only'
import { GoogleGenerativeAI, SchemaType, type Part, type ResponseSchema } from '@google/generative-ai'
import { env } from '@/env'
import { logger } from '@/lib/logger'

export type EntryType = 'lab_report' | 'prescription' | 'symptom_note' | 'general_chat'
export type MetricStatus = 'normal' | 'high' | 'low' | 'unclear'

export interface ExtractedMetric {
  test_name: string
  value: number | null
  unit: string | null
  reference_range: string | null
  status: MetricStatus
}

export interface WhatsAppGeminiExtraction {
  entry_type: EntryType
  summary: string
  metrics: ExtractedMetric[]
  symptoms_mentioned: string[]
  elder_reply: string
}

const PRIMARY_MODEL = 'gemini-2.5-flash'
const FALLBACK_MODELS = ['gemini-1.5-flash', 'gemini-3-flash-preview', 'gemini-flash-lite-latest']

const EXTRACTION_SCHEMA: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    entry_type: {
      type: SchemaType.STRING,
      format: 'enum',
      enum: ['lab_report', 'prescription', 'symptom_note', 'general_chat'],
      description: 'Categorization of the message, document, or audio',
    },
    summary: {
      type: SchemaType.STRING,
      description: 'Concise plain-English clinical summary for the family caregiver',
    },
    metrics: {
      type: SchemaType.ARRAY,
      description: 'Lab biomarkers and vital signs found in the document or message. Set value to null and status to unclear if blurry or unreadable.',
      items: {
        type: SchemaType.OBJECT,
        properties: {
          test_name: { type: SchemaType.STRING },
          value: { type: SchemaType.NUMBER, nullable: true },
          unit: { type: SchemaType.STRING, nullable: true },
          reference_range: { type: SchemaType.STRING, nullable: true },
          status: {
            type: SchemaType.STRING,
            format: 'enum',
            enum: ['normal', 'high', 'low', 'unclear'],
          },
        },
        required: ['test_name', 'status'],
      },
    },
    symptoms_mentioned: {
      type: SchemaType.ARRAY,
      description: 'Any clinical or physical symptoms mentioned in the text or voice note',
      items: { type: SchemaType.STRING },
    },
    elder_reply: {
      type: SchemaType.STRING,
      description: 'Warm, respectful, simple 1-sentence confirmation message sent back to the elder on WhatsApp in the same language they used (English, Hindi, or Hinglish)',
    },
  },
  required: ['entry_type', 'summary', 'metrics', 'symptoms_mentioned', 'elder_reply'],
}

const EXTRACTION_PROMPT = `You are CareDesk AI, an expert clinical AI analyzing an incoming WhatsApp message, medical document, photo, or audio voice note from an elderly parent (senior).

CRITICAL EXTRACTION RULES:
1. Identify entry_type: "lab_report", "prescription", "symptom_note", or "general_chat".
2. For "metrics": Extract all specific lab biomarkers, vitals, or readings. If blurry, cutoff, or unreadable, set "value" to null and "status" to "unclear". NEVER GUESS OR HALLUCINATE NUMBERS.
3. For "symptoms_mentioned": List any symptoms explicitly mentioned (e.g. "headache", "dizziness", "fever"). If none, return [].
4. For "summary": Provide a clear 1-3 sentence summary for the caregiver.
5. For "elder_reply": Write a warm, polite 1-sentence confirmation in the exact same language the elder used (English, Hindi, or Hinglish).`

export async function extractWhatsAppContent(input: {
  text?: string
  mediaBuffer?: Buffer
  mimeType?: string
  caption?: string
}): Promise<WhatsAppGeminiExtraction> {
  const apiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
  if (!apiKey || apiKey === 'placeholder') {
    throw new Error('GEMINI_API_KEY is not configured')
  }

  const genAI = new GoogleGenerativeAI(apiKey)
  const parts: Part[] = [{ text: EXTRACTION_PROMPT }]

  if (input.mediaBuffer && input.mimeType) {
    parts.push({
      inlineData: {
        data: input.mediaBuffer.toString('base64'),
        mimeType: input.mimeType,
      },
    })
  }

  if (input.text) {
    parts.push({ text: `Elder's message text:\n"""\n${input.text}\n"""` })
  }

  if (input.caption) {
    parts.push({ text: `Elder's accompanying photo/document caption:\n"""\n${input.caption}\n"""` })
  }

  const modelsToTry = [PRIMARY_MODEL, ...FALLBACK_MODELS]
  let lastError: Error | null = null

  for (const modelName of modelsToTry) {
    try {
      logger.info({ route: 'extractWhatsAppContent', model: modelName }, 'Calling Gemini with strict JSON schema at temperature 0.0')

      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0.0,
          responseMimeType: 'application/json',
          responseSchema: EXTRACTION_SCHEMA,
        },
      })

      const response = await model.generateContent(parts)
      const rawText = response.response.text()

      const cleaned = rawText
        .replace(/```json\s*/g, '')
        .replace(/```\s*/g, '')
        .trim()

      const start = cleaned.indexOf('{')
      const end = cleaned.lastIndexOf('}')
      const jsonStr = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
      const parsed = JSON.parse(jsonStr) as WhatsAppGeminiExtraction

      return {
        entry_type: parsed.entry_type || 'general_chat',
        summary: parsed.summary || 'WhatsApp message received from elder.',
        metrics: Array.isArray(parsed.metrics) ? parsed.metrics : [],
        symptoms_mentioned: Array.isArray(parsed.symptoms_mentioned) ? parsed.symptoms_mentioned : [],
        elder_reply: parsed.elder_reply || 'Thank you, your message has been received and shared with your caregiver.',
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      logger.warn({ route: 'extractWhatsAppContent', model: modelName, err: lastError.message }, 'Gemini model call failed, trying fallback')
    }
  }

  throw lastError || new Error('All Gemini model extraction attempts failed')
}
