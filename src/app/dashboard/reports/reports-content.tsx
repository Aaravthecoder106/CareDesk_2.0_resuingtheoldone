'use client'

import { useState, useRef, useEffect, useCallback, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/language-context'
import { FolderOpen, Upload, Trash2, RefreshCw, FileText, Loader2, Lock, Eye, Users, MessageSquare, Heart, ShieldCheck, CheckCircle2, Printer } from 'lucide-react'
import { AiOrb } from '@/components/ai-orb'
import { ReportConfirmModal } from '@/components/report-confirm-modal'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useUser } from '@/components/auth-context'

interface Report {
  id: string
  title: string
  file_path: string
  mime_type: string | null
  ai_summary: string | null
  status: string
  confirmation_status?: 'pending_confirmation' | 'confirmed' | 'corrected' | 'rejected'
  created_at: string
}

interface FamilyMember {
  id: string
  owner_id: string
  member_id: string
  relation: string | null
  status: string
  display_name?: string
  connected_user_id?: string
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'text-amber-600',
  processing: 'text-blue-600',
  ready: 'text-green-600',
  failed: 'text-destructive',
}

const PRESIGN_THRESHOLD = 3 * 1024 * 1024 // 3 MB
const MAX_UPLOAD_SIZE = 50 * 1024 * 1024 // 50 MB (matches Supabase Free bucket limit)

function ReportsContent() {
  const { t } = useLanguage()
  const { user } = useUser()
  const isCaregiver = user?.role === 'caregiver' || user?.user_metadata?.elder_care_role === 'caregiver'
  const searchParams = useSearchParams()
  const initialPatient = searchParams.get('patientId') || 'me'

  const [locked, setLocked] = useState<boolean | null>(null)
  const [gatePassword, setGatePassword] = useState('')
  const [gateError, setGateError] = useState('')
  const [unlocking, setUnlocking] = useState(false)

  const [reports, setReports] = useState<Report[]>([])
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([])
  const [selectedPatientId, setSelectedPatientId] = useState<string>(initialPatient)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState('')
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const [confirmReportId, setConfirmReportId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const res = await fetch('/api/library/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'status' }),
        })
        const data = await res.json()
        setLocked(!!data.locked)
      } catch {
        setLocked(false)
      }
    })()
    fetchFamily()
  }, [isCaregiver])

  useEffect(() => {
    if (!isCaregiver) {
      setSelectedPatientId('me')
    }
  }, [isCaregiver])

  useEffect(() => {
    if (isCaregiver && initialPatient && initialPatient !== 'me') {
      setSelectedPatientId(initialPatient)
    }
  }, [initialPatient, isCaregiver])

  async function fetchFamily() {
    try {
      const res = await fetch('/api/family/members')
      if (res.ok) {
        const data = await res.json()
        const accepted = (data.members || []).filter((m: FamilyMember) => m.status === 'accepted')
        setFamilyMembers(accepted)
        if (isCaregiver && accepted.length > 0 && (selectedPatientId === 'me' || !selectedPatientId)) {
          const firstTargetId = accepted[0].connected_user_id || accepted[0].member_id
          setSelectedPatientId(firstTargetId)
        }
      }
    } catch (e) {
      console.error('Failed to load family:', e)
    }
  }

  const fetchReports = useCallback(async (showSpinner = true, targetId = selectedPatientId) => {
    if (showSpinner) setLoading(true)
    try {
      const url = targetId === 'me' ? '/api/reports/list' : `/api/reports/list?patientId=${targetId}`
      const res = await fetch(url)
      const data = await res.json()
      if (data.error) setError(data.error)
      setReports(data.reports || [])
    } catch {
      setError(t('reports.errors.fetchFailed'))
    }
    if (showSpinner) setLoading(false)
  }, [t, selectedPatientId])

  useEffect(() => {
    if (locked === false) fetchReports(true, selectedPatientId)
  }, [locked, selectedPatientId, fetchReports])

  useEffect(() => {
    const busy = reports.some((r) => r.status === 'pending' || r.status === 'processing')
    if (!busy) return
    const t2 = setInterval(() => fetchReports(false, selectedPatientId), 4000)
    return () => clearInterval(t2)
  }, [reports, selectedPatientId, fetchReports])

  async function handleUnlock() {
    setUnlocking(true)
    setGateError('')
    try {
      const res = await fetch('/api/library/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', password: gatePassword }),
      })
      const data = await res.json()
      if (data.ok) setLocked(false)
      else setGateError(t('reports.errors.incorrectPassword'))
    } catch {
      setGateError(t('reports.errors.verificationFailed'))
    }
    setUnlocking(false)
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > MAX_UPLOAD_SIZE) {
      setError(`File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. Maximum is 50 MB.`)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setUploading(true)
    setError('')
    setUploadProgress('')

    try {
      if (file.size > PRESIGN_THRESHOLD) {
        setUploadProgress('Preparing upload...')
        const presignRes = await fetch('/api/reports/presign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, mimeType: file.type, fileSize: file.size }),
        })
        const presignData = await presignRes.json()
        if (!presignData.ok) throw new Error(presignData.error || 'Failed to get upload URL')

        setUploadProgress('Uploading file...')
        const uploadRes = await fetch(presignData.uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
        })
        if (!uploadRes.ok) throw new Error(`Direct upload failed: ${uploadRes.statusText}`)

        setUploadProgress('Finalizing...')
        const finalizeRes = await fetch('/api/reports/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filePath: presignData.filePath,
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            fileSize: file.size,
          }),
        })
        const finalizeData = await finalizeRes.json()
        if (finalizeData.ok) {
          setReports(prev => [finalizeData.report, ...prev])
        } else {
          setError(finalizeData.error || t('reports.errors.uploadFailed'))
        }
      } else {
        const formData = new FormData()
        formData.append('file', file)
        const res = await fetch('/api/reports/upload', { method: 'POST', body: formData })
        const data = await res.json()
        if (data.ok) {
          setReports(prev => [data.report, ...prev])
        } else {
          setError(data.error || t('reports.errors.uploadFailed'))
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(`Upload failed: ${msg}`)
      console.error('Upload error:', err)
    }
    setUploading(false)
    setUploadProgress('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleDelete(id: string) {
    try {
      await fetch(`/api/reports/delete?id=${id}`, { method: 'DELETE' })
      setReports(prev => prev.filter(r => r.id !== id))
    } catch {
      console.error('Delete failed')
    }
  }

  async function handleReanalyze(id: string) {
    setAnalyzing(id)
    setError('')
    try {
      const res = await fetch('/api/reports/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId: id }),
      })
      const data = await res.json()
      if (data.error || data.ok === false) setError(data.error || t('reports.errors.analysisFailed'))
      fetchReports(false, selectedPatientId)
    } catch {
      setError(t('reports.errors.analysisFailed'))
    }
    setAnalyzing(null)
  }

  async function handlePreview(id: string) {
    setPreviewingId(id)
    setError('')
    try {
      const res = await fetch(`/api/reports/preview?id=${id}`)
      const data = await res.json()
      if (data.url) {
        window.open(data.url, '_blank')
      } else {
        setError(data.error || t('reports.errors.previewFailed'))
      }
    } catch {
      setError(t('reports.errors.previewFailed'))
    }
    setPreviewingId(null)
  }

  if (locked === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 animate-fadeIn">
        <AiOrb mode="report" size={20} state="searching" statusText="Verifying medical library access...." />
      </div>
    )
  }

  if (locked) {
    return (
      <div className="p-4 sm:p-5 md:p-8">
        <div className="max-w-md mx-auto mt-12 sm:mt-16 glass-panel organic-radius p-6 sm:p-8">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center">
              <Lock className="size-6 text-secondary" />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-deep-navy">{t('reports.locked.title')}</h2>
              <p className="mt-1 text-[14px] text-on-surface-variant">
                {t('reports.locked.desc')}
              </p>
            </div>
            <input
              type="password"
              value={gatePassword}
              onChange={(e) => setGatePassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
              placeholder={t('reports.locked.placeholder')}
              className="w-full rounded-lg bg-white/50 border border-outline-variant px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-secondary/30 focus:border-secondary"
              autoFocus
            />
            {gateError && <p className="text-sm text-destructive">{gateError}</p>}
            <Button className="w-full btn-primary-gradient" onClick={handleUnlock} disabled={unlocking || !gatePassword}>
              {unlocking ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Lock className="mr-2 size-4" />}
              {t('reports.locked.unlock')}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const activePatient = familyMembers.find(m => m.connected_user_id === selectedPatientId || m.member_id === selectedPatientId)

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1320px] mx-auto">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-[clamp(2rem,3.4vw,2.85rem)] leading-[1.08] tracking-[-0.025em] text-[#0F172A]">
            {isCaregiver ? <>Patient Medical <span className="italic text-[#0F766E]">Reports</span></> : <>Medical Report <span className="italic text-[#0F766E]">Library</span></>}
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475569]">
            {isCaregiver
              ? 'Review verified medical records, blood panels, and clinical histories for your connected patients.'
              : 'Upload, analyze, and review medical documents, blood panels, and clinical histories.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/reports/summary"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#0F172A]/15 bg-white px-4 py-2 text-[13px] font-semibold text-[#0F172A] hover:bg-[#FAF8F4] transition-colors"
          >
            <Printer className="size-3.5 text-[#0F766E]" />
            <span>Doctor Summary</span>
          </Link>
          {!isCaregiver && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                onChange={handleUpload}
                className="hidden"
              />
              <Button onClick={() => fileInputRef.current?.click()} disabled={uploading} className="btn-primary-gradient w-full sm:w-auto">
                {uploading ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 size-4" />
                )}
                {uploading && uploadProgress ? uploadProgress : 'Upload Document'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Plain-English Privacy & Accuracy Trust Strip */}
      <div className="mb-6 rounded-2xl bg-white/80 border border-[#0F172A]/[0.08] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12.5px] text-[#475569]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-[#0F766E] shrink-0" />
          <span>
            <strong className="text-[#0F172A]">Private &amp; verified:</strong> Encrypted storage · Max 50 MB · Only paired family sees records · Alerts fire only after you confirm extracted values.
          </span>
        </div>
        <Link href="/dashboard/settings" className="text-[#0F766E] font-medium hover:underline shrink-0">
          Delete anytime →
        </Link>
      </div>

      {/* If caregiver has no connected patients */}
      {isCaregiver && familyMembers.length === 0 && (
        <div className="glass-panel organic-radius p-8 text-center max-w-lg mx-auto my-10 border border-white">
          <div className="size-14 rounded-full bg-secondary/10 flex items-center justify-center text-secondary mx-auto mb-3">
            <FolderOpen className="size-7" />
          </div>
          <h3 className="text-[17px] font-bold text-deep-navy">No Connected Patients Yet</h3>
          <p className="mt-1.5 text-[13px] text-on-surface-variant leading-relaxed">
            As a caregiver, you monitor the medical reports and lab records uploaded by your connected patients. Connect your patients first to view their shared medical reports.
          </p>
          <Link
            href="/dashboard/family"
            className="mt-4 btn-primary-gradient px-4 py-2 rounded-xl text-[13px] font-bold inline-flex items-center gap-2"
          >
            <Users className="size-4" />
            <span>Connect Patients</span>
          </Link>
        </div>
      )}

      {/* Patient Switcher Tabs (Caregivers Only) */}
      {isCaregiver && familyMembers.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2 bg-surface-container-low/70 p-2.5 rounded-2xl border border-outline-variant/30">
          <span className="text-[12px] font-bold text-deep-navy flex items-center gap-1.5 pl-1 my-auto mr-1">
            <Users className="size-3.5 text-secondary" /> Connected Patient:
          </span>
          {familyMembers.map((m) => {
            const memberTargetId = m.connected_user_id || m.member_id
            const isSelected = selectedPatientId === memberTargetId
            return (
              <button
                key={m.id}
                onClick={() => setSelectedPatientId(memberTargetId)}
                className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-white shadow-sm ring-2 ring-secondary'
                    : 'bg-white text-deep-navy hover:bg-white/80 border border-outline-variant/40'
                }`}
              >
                <Heart className="size-3.5" />
                <span>{m.display_name}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Active Patient Banner */}
      {activePatient && selectedPatientId !== 'me' && (
        <div className="mb-6 glass-panel rounded-2xl p-4 border border-secondary/30 bg-secondary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <p className="text-[14px] font-bold text-deep-navy">
                Viewing Medical Reports for {activePatient.display_name} ({activePatient.relation || 'Connected Patient'})
              </p>
              <p className="text-[12px] text-on-surface-variant">
                Full access enabled via Care Circle. All reports are verified and synchronized in real-time.
              </p>
            </div>
          </div>
          <Link
            href={`/dashboard/chat?patient=${activePatient.connected_user_id || activePatient.member_id}`}
            className="btn-primary-gradient px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            <MessageSquare className="size-3.5" />
            <span>Ask AI About {activePatient.display_name?.split(' ')[0]}</span>
          </Link>
        </div>
      )}

      {/* Uploading & AI Processing State with Thinking Orb */}
      {uploading && (
        <div className="mb-6 flex justify-center py-2">
          <AiOrb mode="report" size={20} statusText={uploadProgress || undefined} />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-4 glass-panel rounded-xl p-4 border border-destructive/30">
          <p className="text-[14px] text-destructive">{error}</p>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-4 animate-fadeIn py-2">
          <div className="flex justify-center py-4">
            <AiOrb mode="report" size={20} state="searching" statusText="Loading medical reports & documents...." />
          </div>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass-panel rounded-xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-lg bg-surface-container-high/70 animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-44 bg-surface-container-high/80 rounded animate-pulse" />
                    <div className="h-3 w-28 bg-surface-container/70 rounded animate-pulse" />
                  </div>
                </div>
                <div className="h-8 w-20 bg-surface-container/60 rounded-md animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      ) : reports.length === 0 ? (
        <div className="glass-panel organic-radius flex flex-col items-center justify-center py-16 border border-white">
          <AiOrb mode="report" size={64} showLabel={false} theme="light" className="mb-3" />
          <h3 className="mt-2 text-[16px] font-bold text-deep-navy">
            {activePatient ? `No reports uploaded for ${activePatient.display_name} yet` : t('reports.empty.title')}
          </h3>
          <p className="mt-1 text-[14px] text-on-surface-variant text-center max-w-sm">
            {activePatient
              ? 'Click "Upload Document" to add lab sheets, prescription slips, or clinical PDFs for this patient.'
              : t('reports.empty.desc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div key={report.id} className={`glass-panel rounded-xl p-4 hover:bg-white/60 transition-all duration-200 cursor-pointer border ${report.status === 'failed' ? 'border-destructive/30' : 'border-outline-variant/30'} relative overflow-hidden`}>
              {report.status === 'failed' && (
                <div className="absolute top-0 left-0 w-1 h-full bg-destructive"></div>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center shrink-0">
                    <FileText className="size-5 text-secondary" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-[16px] font-semibold text-deep-navy">{report.title}</h3>
                    <p className="text-[12px] text-on-surface-variant flex flex-wrap items-center gap-2">
                      <span>{new Date(report.created_at).toLocaleDateString()}</span>
                      <span className={`capitalize ${STATUS_STYLES[report.status] || ''}`}>
                        {report.status === 'ready' ? t('reports.status.analyzed') : report.status}
                        {(report.status === 'pending' || report.status === 'processing') && (
                          <Loader2 className="ml-1 inline size-3 animate-spin" />
                        )}
                      </span>
                      {report.status === 'ready' && report.confirmation_status === 'pending_confirmation' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-100 text-amber-800">
                          {isCaregiver ? 'Awaiting patient confirm' : 'Needs your confirm'}
                        </span>
                      )}
                      {report.status === 'ready' && (report.confirmation_status === 'confirmed' || report.confirmation_status === 'corrected') && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="size-3" /> Verified
                        </span>
                      )}
                    </p>
                    {report.ai_summary && (
                      <div className="mt-2 bg-electric-blue/5 rounded-lg p-2.5 border border-electric-blue/10">
                        <p className="text-[14px] text-on-surface line-clamp-2">
                          {report.ai_summary}
                        </p>
                      </div>
                    )}
                    {!isCaregiver && report.status === 'ready' && report.confirmation_status === 'pending_confirmation' && (
                      <div className="mt-2.5">
                        <Button
                          size="sm"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setConfirmReportId(report.id)
                          }}
                          className="rounded-full bg-[#0F766E] hover:bg-[#0D655E] text-white h-8 px-4 text-[12.5px] font-semibold"
                        >
                          <CheckCircle2 className="mr-1.5 size-3.5" />
                          Verify &amp; Confirm Values
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handlePreview(report.id)}
                    disabled={previewingId === report.id}
                    title={t('reports.viewDocument')}
                    className="hover:bg-surface-container"
                  >
                    {previewingId === report.id ? (
                      <Loader2 className="size-4 animate-spin text-secondary" />
                    ) : (
                      <Eye className="size-4 text-on-surface-variant" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleReanalyze(report.id)}
                    disabled={analyzing === report.id}
                    title={t('reports.reanalyze')}
                    className="hover:bg-surface-container"
                  >
                    {analyzing === report.id ? (
                      <Loader2 className="size-4 animate-spin text-secondary" />
                    ) : (
                      <RefreshCw className="size-4 text-on-surface-variant" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(report.id)}
                    className="hover:bg-destructive/10"
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmReportId && (
        <ReportConfirmModal
          reportId={confirmReportId}
          onClose={() => setConfirmReportId(null)}
          onConfirmed={() => fetchReports(false, selectedPatientId)}
        />
      )}
    </div>
  )
}

export default function ReportsPage() {
  return (
    <Suspense fallback={
      <div className="p-8 flex justify-center">
        <AiOrb mode="report" size={20} state="searching" statusText="Loading Medical Library...." />
      </div>
    }>
      <ReportsContent />
    </Suspense>
  )
}
