import 'server-only'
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

export interface ExtractedMedication {
  name: string
  dose: string | null
  frequency: string | null
}

export interface ExtractedCondition {
  name: string
  status: 'active' | 'resolved' | 'chronic' | null
}

export interface ElderMedicalContext {
  elderName: string
  caregiverName?: string
  isFirstInteraction?: boolean
  recentReports: string[]
  recentLabs: string[]
  activeMedications: string[]
  conditions: string[]
  recentConversation: string[]
}

export interface WhatsAppGeminiExtraction {
  entry_type: EntryType
  summary: string
  metrics: ExtractedMetric[]
  medications: ExtractedMedication[]
  conditions: ExtractedCondition[]
  symptoms_mentioned: string[]
  elder_reply: string
}

const PRIMARY_MODEL = 'gemini-3.5-flash-lite'
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-flash-lite-latest']
const PER_MODEL_TIMEOUT_MS = 18_000

const EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    entry_type: {
      type: 'STRING',
      enum: ['lab_report', 'prescription', 'symptom_note', 'general_chat'],
      description: 'Categorization of the message, document, or audio',
    },
    summary: {
      type: 'STRING',
      description: 'Concise plain-English clinical summary for the family caregiver',
    },
    metrics: {
      type: 'ARRAY',
      description: 'Lab biomarkers and vital signs found. Set value to null and status to unclear if blurry or unreadable.',
      items: {
        type: 'OBJECT',
        properties: {
          test_name: { type: 'STRING' },
          value: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          reference_range: { type: 'STRING', nullable: true },
          status: {
            type: 'STRING',
            enum: ['normal', 'high', 'low', 'unclear'],
          },
        },
        required: ['test_name', 'status'],
      },
    },
    medications: {
      type: 'ARRAY',
      description: 'Medications mentioned or prescribed',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          dose: { type: 'STRING', nullable: true },
          frequency: { type: 'STRING', nullable: true },
        },
        required: ['name'],
      },
    },
    conditions: {
      type: 'ARRAY',
      description: 'Diagnosed medical conditions mentioned',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          status: {
            type: 'STRING',
            enum: ['active', 'resolved', 'chronic'],
            nullable: true,
          },
        },
        required: ['name'],
      },
    },
    symptoms_mentioned: {
      type: 'ARRAY',
      description: 'Physical or clinical symptoms mentioned by the elder',
      items: { type: 'STRING' },
    },
    elder_reply: {
      type: 'STRING',
      description: 'Warm, conversational WhatsApp reply to the elder in their language (English, Hindi, or Hinglish), grounded in their medical records when answering questions.',
    },
  },
  required: ['entry_type', 'summary', 'metrics', 'medications', 'conditions', 'symptoms_mentioned', 'elder_reply'],
}

const EXTRACTION_PROMPT = `You are CareDesk AI, a warm, empathetic personal health assistant chatting directly with an elderly parent (senior) on WhatsApp, while keeping their family caregiver informed in the CareDesk dashboard.

CRITICAL RULES:
1. Classify "entry_type": "lab_report", "prescription", "symptom_note", or "general_chat".
2. Extract "metrics": Lab values and vitals from documents, photos, voice notes, or text. If blurry, cut off, or unreadable, set "value" to null and "status" to "unclear". NEVER guess numbers.
3. Extract "medications" (name, dose, frequency) and "conditions" (name, status) if present.
4. Extract "symptoms_mentioned" (e.g. "dizziness", "headache", "fever").
5. Write "summary": A clear, objective 1-3 sentence clinical note for the family caregiver.
6. Write "elder_reply":
   - Respond directly to the elder in WhatsApp in the EXACT SAME LANGUAGE & tone they used (English, Hindi, or Hinglish).
   - If "First Interaction" is YES: FIRST greet the elder warmly by name, introduce yourself as CareDesk AI, clearly tell them that their caregiver (<Caregiver Name>) has connected with them here to look after their health, and mention they can share lab report photos/PDFs, voice notes, or health questions right in this WhatsApp chat—then address their message!
   - If they asked a health question, answer clearly using ONLY their verified Medical Context below in 2-4 simple WhatsApp-friendly sentences.
   - If they sent a lab report, prescription, or symptom note, warmly confirm it has been saved and shared with their caregiver (<Caregiver Name>), and gently remind them to consult their doctor for medical decisions.`

function formatMedicalContext(ctx?: ElderMedicalContext): string {
  if (!ctx) return ''
  const sections: string[] = [
    `Elder Name: ${ctx.elderName}`,
    `Caregiver Name: ${ctx.caregiverName || 'Your family caregiver'}`,
    `First Interaction: ${ctx.isFirstInteraction ? 'YES' : 'NO'}`,
  ]
  if (ctx.recentReports.length > 0) sections.push(`Recent Reports:\n${ctx.recentReports.join('\n')}`)
  if (ctx.recentLabs.length > 0) sections.push(`Recent Lab Results:\n${ctx.recentLabs.join('\n')}`)
  if (ctx.activeMedications.length > 0) sections.push(`Active Medications:\n${ctx.activeMedications.join('\n')}`)
  if (ctx.conditions.length > 0) sections.push(`Conditions:\n${ctx.conditions.join('\n')}`)
  if (ctx.recentConversation.length > 0) sections.push(`Recent WhatsApp Conversation:\n${ctx.recentConversation.join('\n')}`)
  return `\n\n--- VERIFIED MEDICAL CONTEXT ---\n${sections.join('\n\n')}\n--------------------------------`
}

type GeminiRestPart =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } }

export async function extractWhatsAppContent(input: {
  text?: string
  mediaBuffer?: Buffer
  mimeType?: string
  caption?: string
  medicalContext?: ElderMedicalContext
}): Promise<WhatsAppGeminiExtraction> {
  const apiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
  if (!apiKey || apiKey === 'placeholder') {
    throw new Error('GEMINI_API_KEY is not configured')
  }

  const parts: GeminiRestPart[] = [{ text: EXTRACTION_PROMPT + formatMedicalContext(input.medicalContext) }]

  if (input.mediaBuffer && input.mimeType) {
    parts.push({
      inlineData: {
        data: input.mediaBuffer.toString('base64'),
        mimeType: input.mimeType,
      },
    })
  }

  if (input.text) {
    parts.push({ text: `Elder's WhatsApp message:\n"""\n${input.text}\n"""` })
  }

  if (input.caption) {
    parts.push({ text: `Elder's photo/document caption:\n"""\n${input.caption}\n"""` })
  }

  const modelsToTry = [PRIMARY_MODEL, ...FALLBACK_MODELS]
  let lastError: Error | null = null

  for (const modelName of modelsToTry) {
    try {
      logger.info({ route: 'extractWhatsAppContent', model: modelName }, 'Calling Gemini with medical context and JSON schema')

      const generationConfig: Record<string, unknown> = {
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_SCHEMA,
      }
      if (modelName === 'gemini-3.5-flash-lite' || modelName === 'gemini-4-hydrogen') {
        generationConfig.thinkingConfig = { thinkingLevel: 'LOW' }
      } else {
        generationConfig.temperature = 0.0
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig,
        }),
        signal: AbortSignal.timeout(PER_MODEL_TIMEOUT_MS),
      })

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        throw new Error(`Gemini ${modelName} HTTP ${res.status}: ${errBody.slice(0, 400)}`)
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string; thought?: boolean }> }
        }>
      }

      const candidateParts = data.candidates?.[0]?.content?.parts || []
      const rawText = candidateParts
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('')

      if (!rawText) {
        throw new Error(`Gemini ${modelName} returned empty text`)
      }

      const cleaned = rawText.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
      const start = cleaned.indexOf('{')
      const end = cleaned.lastIndexOf('}')
      const jsonStr = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
      const parsed = JSON.parse(jsonStr) as WhatsAppGeminiExtraction

      return {
        entry_type: parsed.entry_type || 'general_chat',
        summary: parsed.summary || 'WhatsApp message received from elder.',
        metrics: Array.isArray(parsed.metrics) ? parsed.metrics : [],
        medications: Array.isArray(parsed.medications) ? parsed.medications : [],
        conditions: Array.isArray(parsed.conditions) ? parsed.conditions : [],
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

export async function generateDailyCheckinPrompt(ctx: ElderMedicalContext): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
  const fallback =
    `Namaste ${ctx.elderName}! CareDesk AI checking in on behalf of ${ctx.caregiverName || 'your caregiver'}. How are you feeling today, and have you taken your daily medicines? Feel free to reply by text, voice note, or share any new report photo.`

  if (!apiKey || apiKey === 'placeholder') {
    return fallback
  }

  const prompt =
    `You are CareDesk AI initiating a warm daily health check-in message on WhatsApp with an elderly person (` +
    `${ctx.elderName}) on behalf of their caregiver (${ctx.caregiverName || 'family caregiver'}).\n` +
    `Write a friendly, caring 2-sentence WhatsApp message starting with a warm greeting ("Namaste ${ctx.elderName}!"). ` +
    `Gently ask how they are feeling today, and if their Medical Context lists active medications or a recent lab/symptom note, lightly mention checking on that. Invite them to reply with a text, voice note, or any new report photo. Keep it simple, natural, and under 280 characters.` +
    formatMedicalContext(ctx)

  for (const modelName of [PRIMARY_MODEL, ...FALLBACK_MODELS]) {
    try {
      const generationConfig: Record<string, unknown> = {}
      if (modelName === 'gemini-3.5-flash-lite' || modelName === 'gemini-4-hydrogen') {
        generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' }
      } else {
        generationConfig.temperature = 0.3
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig,
        }),
        signal: AbortSignal.timeout(12_000),
      })

      if (!res.ok) continue
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
      }
      const text = (data.candidates?.[0]?.content?.parts || [])
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('')
        .trim()

      if (text) return text
    } catch {
      // Fallback to next model
    }
  }

  return fallback
}
