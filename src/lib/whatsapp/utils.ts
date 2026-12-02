export type MetricStatus = 'normal' | 'high' | 'low' | 'unclear'

export interface CorrelationResult {
  isCorrelated: boolean
  correlatedTests: string[]
  reason: string
}

export function normalizePhoneNumber(rawPhone: string): string {
  if (!rawPhone) return ''
  return rawPhone.replace(/\D/g, '')
}

export function getPhoneLookupVariants(rawPhone: string): string[] {
  const digits = normalizePhoneNumber(rawPhone)
  if (!digits) return []
  const variants = new Set<string>([digits, `+${digits}`, rawPhone.trim()])
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2)
    variants.add(local)
    variants.add(`0${local}`)
  }
  if (digits.length === 10) {
    variants.add(`91${digits}`)
    variants.add(`+91${digits}`)
  }
  return Array.from(variants)
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

export function checkSymptomAbnormalCorrelation(
  symptoms: string[],
  abnormalLabs: Array<{ test_name: string; flag: string | null; value: number | null; unit: string | null }>
): CorrelationResult {
  if (!symptoms?.length || !abnormalLabs?.length) {
    return { isCorrelated: false, correlatedTests: [], reason: 'No symptoms or no abnormal labs to compare' }
  }
  const symptomsLower = symptoms.map((s) => s.toLowerCase())
  const correlatedTests = new Set<string>()
  const rules = [
    {
      symptoms: ['dizziness', 'headache', 'chest pain', 'chest tightness', 'palpitations', 'shortness of breath', 'breathlessness', 'lightheadedness'],
      testKeywords: ['blood pressure', 'bp', 'systolic', 'diastolic', 'cholesterol', 'ldl', 'triglycerides', 'troponin', 'ecg'],
    },
    {
      symptoms: ['thirst', 'frequent urination', 'urination', 'fatigue', 'tiredness', 'weakness', 'blurred vision', 'numbness', 'tingling'],
      testKeywords: ['glucose', 'sugar', 'fasting glucose', 'postprandial', 'hba1c', 'insulin'],
    },
    {
      symptoms: ['swelling', 'edema', 'puffy', 'decreased urination', 'nausea', 'vomiting', 'cramps', 'itchy skin'],
      testKeywords: ['creatinine', 'bun', 'urea', 'egfr', 'potassium', 'sodium', 'uric acid', 'microalbumin', 'protein'],
    },
    {
      symptoms: ['pale', 'fatigue', 'extreme tiredness', 'weakness', 'cold hands', 'shortness of breath'],
      testKeywords: ['hemoglobin', 'hb', 'rbc', 'ferritin', 'iron', 'hematocrit', 'platelets', 'platelet'],
    },
    {
      symptoms: ['fever', 'chills', 'body ache', 'jaundice', 'yellow eyes', 'abdominal pain'],
      testKeywords: ['wbc', 'crp', 'esr', 'sgot', 'sgpt', 'alt', 'ast', 'bilirubin', 'leukocyte'],
    },
    {
      symptoms: ['weight gain', 'weight loss', 'cold intolerance', 'heat intolerance', 'tremors', 'sluggish'],
      testKeywords: ['tsh', 't3', 't4', 'thyroid'],
    },
  ]
  for (const lab of abnormalLabs) {
    const testNameLower = lab.test_name.toLowerCase()
    if (lab.flag?.toLowerCase() === 'critical') {
      correlatedTests.add(`${lab.test_name} (CRITICAL)`)
    }
    for (const rule of rules) {
      const symptomMatch = rule.symptoms.some((sym) =>
        symptomsLower.some((userSym) => userSym.includes(sym) || sym.includes(userSym))
      )
      const testMatch = rule.testKeywords.some((kw) => testNameLower.includes(kw))
      if (symptomMatch && testMatch) correlatedTests.add(lab.test_name)
    }
  }
  const matches = Array.from(correlatedTests)
  if (matches.length > 0) {
    return {
      isCorrelated: true,
      correlatedTests: matches,
      reason: `Reported symptoms (${symptoms.join(', ')}) correlate clinically with recent abnormal readings for: ${matches.join(', ')}`,
    }
  }
  return { isCorrelated: false, correlatedTests: [], reason: 'Symptoms reported without immediate correlation to flagged labs' }
}
