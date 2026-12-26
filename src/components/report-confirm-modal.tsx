'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, AlertTriangle, Loader2, X, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface LabReading {
  id: string
  test_name: string
  value: number | null
  unit: string | null
  flag: string | null
  ai_confidence: number | null
  confirmation_status: string
}

interface ReportConfirmModalProps {
  reportId: string
  onClose: () => void
  onConfirmed: () => void
}

export function ReportConfirmModal({ reportId, onClose, onConfirmed }: ReportConfirmModalProps) {
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [overallConfidence, setOverallConfidence] = useState<number | null>(null)
  const [labs, setLabs] = useState<LabReading[]>([])
  const [editedIds, setEditedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    ;(async () => {
      try {
        const res = await fetch(`/api/reports/confirm?reportId=${reportId}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not load readings')
        setTitle(data.report?.title || 'Lab Report')
        setSummary(data.report?.ai_summary || '')
        setOverallConfidence(
          typeof data.report?.ai_confidence === 'number' ? data.report.ai_confidence : null
        )
        setLabs(data.labResults || [])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load readings')
      } finally {
        setLoading(false)
      }
    })()
  }, [reportId])

  function updateLabValue(id: string, raw: string) {
    const parsed = raw.trim() === '' ? null : Number(raw)
    setLabs((prev) =>
      prev.map((l) => (l.id === id ? { ...l, value: Number.isNaN(parsed) ? l.value : parsed } : l))
    )
    setEditedIds((prev) => new Set(prev).add(id))
  }

  function updateLabFlag(id: string, flag: string) {
    setLabs((prev) => prev.map((l) => (l.id === id ? { ...l, flag } : l)))
    setEditedIds((prev) => new Set(prev).add(id))
  }

  async function submitAction(action: 'confirm' | 'reject') {
    setSubmitting(true)
    setError('')
    try {
      const corrections =
        action === 'confirm'
          ? labs
              .filter((l) => editedIds.has(l.id))
              .map((l) => ({
                id: l.id,
                value: l.value,
                unit: l.unit,
                flag: (l.flag as 'normal' | 'high' | 'low' | 'critical' | null) ?? undefined,
              }))
          : undefined

      const res = await fetch('/api/reports/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, action, corrections }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save confirmation')
      onConfirmed()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Verify extracted lab values"
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[#FAF8F4] border border-[#0F172A]/10 p-6 sm:p-8 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#0F766E]">
              <ShieldCheck className="size-3.5" />
              Verify Before Sharing
            </p>
            <h2 className="mt-1 font-serif text-[28px] leading-tight text-[#0F172A]">
              Confirm values from <span className="italic text-[#0F766E]">{title}</span>
            </h2>
            <p className="mt-1 text-[13.5px] text-[#475569]">
              Your caregiver will <strong>never</strong> receive panic alerts until you confirm these numbers look right.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-[#64748B] hover:bg-[#0F172A]/5 hover:text-[#0F172A]"
          >
            <X className="size-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#64748B]">
            <Loader2 className="size-4 animate-spin" />
            Loading extracted readings…
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {summary && (
              <div className="rounded-2xl bg-white border border-[#0F172A]/[0.08] px-4 py-3 text-[13.5px] text-[#334155]">
                {summary}
                {overallConfidence !== null && (
                  <p className="mt-1.5 text-[11.5px] text-[#64748B]">
                    AI clarity confidence: <strong>{Math.round(overallConfidence * 100)}%</strong>
                  </p>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-700">
                {error}
              </div>
            )}

            {labs.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#0F172A]/[0.08] p-5 text-[13.5px] text-[#475569]">
                No numeric lab readings were extracted. Tap Confirm to mark this report reviewed.
              </div>
            ) : (
              <div className="space-y-2.5">
                {labs.map((lab) => {
                  const lowConfidence = lab.ai_confidence !== null && lab.ai_confidence < 0.75
                  const isFlagged = lab.flag && lab.flag !== 'normal'
                  return (
                    <div
                      key={lab.id}
                      className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between ${
                        lowConfidence || isFlagged
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-white border-[#0F172A]/[0.08]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-1.5">
                          {(lowConfidence || isFlagged) && (
                            <AlertTriangle className="size-3.5 text-amber-600 shrink-0" />
                          )}
                          <span className="truncate">{lab.test_name}</span>
                        </p>
                        {lowConfidence && (
                          <p className="text-[11.5px] text-amber-800 mt-0.5">
                            Lower image clarity ({Math.round((lab.ai_confidence || 0) * 100)}%) — please double-check
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          step="any"
                          value={lab.value ?? ''}
                          onChange={(e) => updateLabValue(lab.id, e.target.value)}
                          aria-label={`${lab.test_name} value`}
                          className="w-24 rounded-xl border border-[#0F172A]/15 bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-[#0F172A] outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                        />
                        <span className="text-[12.5px] text-[#64748B] min-w-[44px]">
                          {lab.unit || ''}
                        </span>
                        <select
                          value={lab.flag || 'normal'}
                          onChange={(e) => updateLabFlag(lab.id, e.target.value)}
                          aria-label={`${lab.test_name} flag`}
                          className="rounded-xl border border-[#0F172A]/15 bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#0F172A] outline-none"
                        >
                          <option value="normal">Normal</option>
                          <option value="low">Low</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="pt-4 border-t border-[#0F172A]/[0.08] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => submitAction('reject')}
                className="rounded-full"
              >
                Discard Misread
              </Button>

              <Button
                disabled={submitting}
                onClick={() => submitAction('confirm')}
                className="rounded-full bg-[#0F766E] hover:bg-[#0D655E] text-white px-6"
              >
                {submitting ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-2 size-4" />
                )}
                {editedIds.size > 0 ? 'Save Fixes & Confirm' : 'Confirm & Notify Family'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
