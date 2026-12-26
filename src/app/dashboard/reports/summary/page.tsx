'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Printer, Loader2, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface SummaryData {
  metrics?: { healthScore?: number; activeMeds?: number; totalReports?: number }
  latestLabs?: { test_name: string; value: number | null; unit: string | null; flag: string | null; test_date?: string }[]
  medications?: { name: string; dose: string | null; frequency: string | null }[]
  conditions?: { name: string; status: string | null }[]
}

export default function DoctorSummaryPage() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<SummaryData | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const res = await fetch('/api/analytics/data')
        if (res.ok) {
          const json = await res.json()
          setData(json.analytics || json)
        }
      } catch {
        // Leave null
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const labs = data?.latestLabs || []
  const meds = data?.medications || []
  const conditions = data?.conditions || []

  return (
    <div className="min-h-screen bg-[#FAF8F4] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
          <Link
            href="/dashboard/reports"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="size-4" />
            Back to Reports
          </Link>
          <Button
            onClick={() => window.print()}
            className="rounded-full bg-[#0F766E] hover:bg-[#0D655E] text-white"
          >
            <Printer className="mr-2 size-4" />
            Print / Save as PDF
          </Button>
        </div>

        <article className="rounded-3xl bg-white border border-[#0F172A]/[0.08] p-8 sm:p-10 shadow-sm print:border-0 print:shadow-none print:p-0">
          <header className="border-b border-[#0F172A]/[0.08] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
                CareDesk · Clinical Visit Summary
              </p>
              <h1 className="mt-1 font-serif text-[34px] leading-tight text-[#0F172A]">
                Doctor Visit Health Brief
              </h1>
            </div>
            <p className="text-[12.5px] text-[#64748B]">
              Generated {new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}
            </p>
          </header>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#64748B]">
              <Loader2 className="size-4 animate-spin" />
              Preparing summary…
            </div>
          ) : (
            <div className="mt-6 space-y-8">
              <section>
                <h2 className="font-serif text-[22px] text-[#0F172A] mb-3">Latest Biomarkers</h2>
                {labs.length === 0 ? (
                  <p className="text-[14px] text-[#64748B]">No confirmed lab results available yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13.5px] border-collapse">
                      <thead>
                        <tr className="border-b border-[#0F172A]/10 text-[#64748B]">
                          <th className="py-2 pr-4 font-semibold">Marker</th>
                          <th className="py-2 px-4 font-semibold">Value</th>
                          <th className="py-2 pl-4 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {labs.map((lab, idx) => (
                          <tr key={`${lab.test_name}-${idx}`} className="border-b border-[#0F172A]/[0.06]">
                            <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{lab.test_name}</td>
                            <td className="py-2.5 px-4 text-[#334155]">
                              {lab.value ?? '—'} {lab.unit || ''}
                            </td>
                            <td className="py-2.5 pl-4 uppercase text-[11.5px] font-semibold">
                              <span
                                className={
                                  lab.flag && lab.flag !== 'normal' ? 'text-amber-700' : 'text-emerald-700'
                                }
                              >
                                {lab.flag || 'normal'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <section>
                  <h2 className="font-serif text-[22px] text-[#0F172A] mb-3">Active Medications</h2>
                  {meds.length === 0 ? (
                    <p className="text-[14px] text-[#64748B]">None recorded.</p>
                  ) : (
                    <ul className="space-y-2 text-[14px] text-[#334155]">
                      {meds.map((m, i) => (
                        <li key={`${m.name}-${i}`}>
                          <strong className="text-[#0F172A]">{m.name}</strong>
                          {m.dose ? ` · ${m.dose}` : ''}
                          {m.frequency ? ` (${m.frequency})` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section>
                  <h2 className="font-serif text-[22px] text-[#0F172A] mb-3">Recorded Conditions</h2>
                  {conditions.length === 0 ? (
                    <p className="text-[14px] text-[#64748B]">None recorded.</p>
                  ) : (
                    <ul className="space-y-2 text-[14px] text-[#334155]">
                      {conditions.map((c, i) => (
                        <li key={`${c.name}-${i}`}>
                          <strong className="text-[#0F172A]">{c.name}</strong>
                          {c.status ? ` · ${c.status}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          <footer className="mt-10 pt-5 border-t border-[#0F172A]/[0.08] flex items-start gap-2.5 text-[12px] text-[#64748B]">
            <ShieldAlert className="size-4 shrink-0 text-amber-600 mt-0.5" />
            <p>
              <strong>Medical Disclaimer:</strong> Generated by CareDesk (www.caredesk.site) from user-uploaded
              reports for informational discussion with a licensed physician. Not a medical diagnosis.
            </p>
          </footer>
        </article>
      </div>
    </div>
  )
}
