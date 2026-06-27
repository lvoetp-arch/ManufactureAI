'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import TopNav from '@/components/TopNav'
import { emailAPI, TokenStorage } from '@/lib/api'
import type { AuthResponse, EmailSettings, EmailLog, EmailAttachment } from '@/types'

// ── 狀態徽章 ─────────────────────────────────────────────────────────────────
const STATUS_BADGE: Record<string, string> = {
  '收到':    'bg-blue-500/20 text-blue-300 border border-blue-500/30',
  '已清洗':  'bg-amber-500/20 text-amber-300 border border-amber-500/30',
  '已建RFQ': 'bg-green-500/20 text-green-300 border border-green-500/30',
  '已忽略':  'bg-steel-700 text-steel-400 border border-steel-600',
}

const STATUS_TABS = ['全部', '收到', '已清洗', '已建RFQ', '已忽略'] as const
type StatusTab = typeof STATUS_TABS[number]

const SORT_OPTIONS = [
  { value: 'date_desc',   label: '日期：新 → 舊' },
  { value: 'date_asc',    label: '日期：舊 → 新' },
  { value: 'status',      label: '狀態排序' },
  { value: 'sender_az',   label: '寄件人 A → Z' },
] as const
type SortOption = typeof SORT_OPTIONS[number]['value']

const STATUS_ORDER: Record<string, number> = { '收到': 0, '已清洗': 1, '已建RFQ': 2, '已忽略': 3 }
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[status] ?? 'bg-steel-700 text-steel-400'}`}>
      {status}
    </span>
  )
}

function AttachmentIcon({ type }: { type: EmailAttachment['type'] }) {
  if (type === 'step') return <span className="text-xs font-bold bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded">.STEP</span>
  if (type === 'pdf')  return <span className="text-xs font-bold bg-red-500/20 text-red-300 px-1.5 py-0.5 rounded">.PDF</span>
  return <span className="text-xs font-bold bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded">IMG</span>
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// ── 附件列表 ─────────────────────────────────────────────────────────────────
function AttachmentSection({ attachments }: { attachments: EmailAttachment[] }) {
  if (!attachments || attachments.length === 0) return null
  return (
    <div className="border border-purple-500/30 rounded-xl overflow-hidden">
      <div className="bg-purple-500/10 px-4 py-2">
        <span className="text-purple-300 text-xs font-semibold">
          附件（{attachments.length} 個）— AI 已分析，報價時自動帶入
        </span>
      </div>
      <div className="divide-y divide-steel-700">
        {attachments.map((att, i) => {
          const a = att.analysis || {}
          const dims = (a.dimensions_mm as Record<string, number>) || {}
          const hasAnalysis = !a.error && !(a as any).skipped && Object.keys(a).length > 0
          return (
            <div key={i} className="px-4 py-3">
              <div className="flex items-center gap-2 mb-1">
                <AttachmentIcon type={att.type} />
                <span className="text-white text-sm font-medium flex-1 truncate">{att.filename}</span>
                <span className="text-steel-500 text-xs">{formatBytes(att.size)}</span>
                {att.url && (
                  <a href={att.url} target="_blank" rel="noopener noreferrer"
                    className="text-amber-400 hover:text-amber-300 text-xs transition-colors">
                    開檔
                  </a>
                )}
              </div>
              {att.type !== 'step' && hasAnalysis && (
                <div className="mt-2 text-xs text-steel-300 space-y-0.5">
                  {(a.part_type as string) && <p>零件類型：{a.part_type as string}</p>}
                  {(a.complexity as string) && (
                    <p>複雜度：<span className={
                      (a.complexity as string) === 'low' ? 'text-green-400' :
                      (a.complexity as string) === 'high' ? 'text-red-400' : 'text-amber-400'
                    }>{a.complexity as string}</span></p>
                  )}
                  {(dims.length || dims.diameter) && (
                    <p>尺寸：{dims.diameter
                      ? `直徑 phi${dims.diameter} mm`
                      : [dims.length, dims.width, dims.height].filter(Boolean).join(' x ') + ' mm'}
                    </p>
                  )}
                  {(a.estimated_processes as string[])?.length > 0 && (
                    <p>建議加工：{(a.estimated_processes as string[]).join('、')}</p>
                  )}
                  {(a.tolerance_class as string) && <p>公差等級：{a.tolerance_class as string}</p>}
                  {(a.surface_roughness as string) && <p>表面粗糙度：{a.surface_roughness as string}</p>}
                </div>
              )}
              {att.type === 'step' && hasAnalysis && (
                <div className="mt-2 text-xs text-steel-300 space-y-0.5">
                  {dims.length != null && (
                    <p>尺寸：{dims.length} x {dims.width} x {dims.height} mm</p>
                  )}
                  {(a.volume_mm3 as number) != null && (
                    <p>體積：{((a.volume_mm3 as number) / 1000).toFixed(2)} cm3</p>
                  )}
                  {(a.hole_count as number) > 0 && <p>偵測圓孔：{a.hole_count as number} 個</p>}
                  {(a.parsed_by as string) && <p className="text-steel-500">解析工具：{a.parsed_by as string}</p>}
                </div>
              )}
              {(a as any).skipped && <p className="mt-1 text-xs text-amber-400">⚠️ {(a as any).reason}</p>}
              {(a.error as string) && <p className="mt-1 text-xs text-red-400">AI 分析失敗：{a.error as string}</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── 確認 Modal ───────────────────────────────────────────────────────────────
interface ConfirmModalProps {
  log: EmailLog
  onClose: () => void
  onConfirm: (logId: string, data: {
    product_name?: string; material?: string
    processes?: string; quantity?: number; notes?: string
  }) => Promise<void>
}

function ConfirmModal({ log, onClose, onConfirm }: ConfirmModalProps) {
  const p = log.parsed_rfq ?? {}
  const [form, setForm] = useState({
    product_name: p.product_name ?? log.email_subject ?? '',
    material:     p.material ?? '',
    processes:    p.processes ?? '',
    quantity:     String(p.quantity ?? ''),
    notes:        p.notes ?? '',
  })
  const [loading, setLoading] = useState(false)
  const hasAttachments = (log.attachments?.length ?? 0) > 0

  async function handleSubmit() {
    setLoading(true)
    await onConfirm(log.id, {
      ...form,
      quantity: form.quantity ? parseInt(form.quantity) : undefined,
    })
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-steel-800 border border-steel-700 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-steel-700 shrink-0">
          <h2 className="text-white font-bold text-lg">確認建立 RFQ</h2>
          <p className="text-steel-400 text-sm mt-1 truncate">信件：{log.email_subject}</p>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {log.parsed_rfq && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-sm text-amber-200 space-y-0.5">
              <p className="font-semibold text-amber-300 mb-1">AI 清洗結果（可修改）</p>
              {p.surface_finish    && <p>表面處理：{p.surface_finish}</p>}
              {p.dimensions        && <p>尺寸：{p.dimensions}</p>}
              {p.tolerance_class   && <p>公差等級：{p.tolerance_class}</p>}
              {p.surface_roughness && <p>表面粗糙度：{p.surface_roughness}</p>}
            </div>
          )}
          {hasAttachments && (
            <>
              <div className="bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-2.5 text-xs text-green-300">
                ✅ 此信件含 {log.attachments!.length} 個附件，確認後進入報價頁時將<strong className="text-green-200">自動帶入</strong>，無需手動上傳
              </div>
              <AttachmentSection attachments={log.attachments!} />
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">品名 *</span>
              <input className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.product_name} onChange={e => setForm(f => ({ ...f, product_name: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-steel-400 text-xs">材質</span>
              <input className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.material} onChange={e => setForm(f => ({ ...f, material: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-steel-400 text-xs">數量</span>
              <input type="number" className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">加工方式</span>
              <input className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.processes} placeholder="例：CNC 車削, 鑽孔" onChange={e => setForm(f => ({ ...f, processes: e.target.value }))} />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">備註</span>
              <textarea rows={2} className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400 resize-none"
                value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </label>
          </div>
        </div>
        <div className="p-6 pt-0 flex gap-3 shrink-0">
          <button onClick={onClose}
            className="flex-1 px-4 py-2 bg-steel-700 hover:bg-steel-600 text-steel-200 rounded-xl text-sm transition-colors">
            取消
          </button>
          <button onClick={handleSubmit} disabled={loading || !form.product_name}
            className="flex-1 px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold rounded-xl text-sm transition-colors">
            {loading ? '建立中…' : '確認建立 RFQ'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── CSV 匯出 ─────────────────────────────────────────────────────────────────
function exportCSV(logs: EmailLog[]) {
  const headers = ['狀態', '主旨', '寄件人', '日期', '品名', '材質', '數量', '加工', '附件數']
  const rows = logs.map(l => {
    const p = l.parsed_rfq ?? {}
    return [
      l.status,
      l.email_subject ?? '',
      l.email_from ?? '',
      l.email_date ? new Date(l.email_date).toLocaleDateString('zh-TW') : '',
      p.product_name ?? '',
      p.material ?? '',
      p.quantity ?? '',
      p.processes ?? '',
      (l.attachments?.length ?? 0).toString(),
    ].map(v => `"${String(v).replace(/"/g, '""')}"`)
  })
  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
  const bom = '\uFEFF'
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `email_logs_${new Date().toISOString().slice(0,10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ── 主頁面 ───────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const router = useRouter()
  const [user, setUser]             = useState<AuthResponse['user'] | null>(null)
  const [settings, setSettings]     = useState<EmailSettings | null>(null)
  const [logs, setLogs]             = useState<EmailLog[]>([])
  const [loading, setLoading]       = useState(true)
  const [syncing, setSyncing]       = useState(false)
  const [syncMsg, setSyncMsg]       = useState('')
  const [confirmLog, setConfirmLog] = useState<EmailLog | null>(null)
  const [toast, setToast]           = useState('')

  // ── 篩選 / 排序 / 分頁狀態 ──
  const [activeTab, setActiveTab]     = useState<StatusTab>('全部')
  const [searchSender, setSearchSender] = useState('')
  const [searchSubject, setSearchSubject] = useState('')
  const [dateFrom, setDateFrom]       = useState('')
  const [dateTo, setDateTo]           = useState('')
  const [readFilter, setReadFilter]   = useState<'all' | 'unread' | 'read'>('all')
  const [sortBy, setSortBy]           = useState<SortOption>('date_desc')
  const [pageSize, setPageSize]       = useState(20)
  const [page, setPage]               = useState(1)

  useEffect(() => {
    const u = TokenStorage.getUser()
    if (!u) { router.push('/login'); return }
    setUser(u)
    const params = new URLSearchParams(window.location.search)
    if (params.get('success') === 'gmail_connected') {
      showToast('Gmail 綁定成功！')
      window.history.replaceState({}, '', '/settings')
    } else if (params.get('error')) {
      showToast('Gmail 綁定失敗，請重試')
      window.history.replaceState({}, '', '/settings')
    }
    loadData()
  }, [])

  // 篩選條件變動時回第一頁
  useEffect(() => { setPage(1) }, [activeTab, searchSender, searchSubject, dateFrom, dateTo, readFilter, sortBy])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function loadData() {
    setLoading(true)
    const [s, l] = await Promise.all([emailAPI.getSettings(), emailAPI.getLogs()])
    setSettings(s)
    setLogs(l)
    setLoading(false)
  }

  // ── 已讀 / 未讀：以 status === '收到' 視為未讀 ──
  const isUnread = (l: EmailLog) => l.status === '收到'

  // ── 篩選 + 排序 ──
  const filteredLogs = useMemo(() => {
    let result = [...logs]

    // 狀態 tab
    if (activeTab !== '全部') result = result.filter(l => l.status === activeTab)

    // 已讀 / 未讀
    if (readFilter === 'unread') result = result.filter(isUnread)
    if (readFilter === 'read')   result = result.filter(l => !isUnread(l))

    // 寄件人搜尋
    if (searchSender.trim()) {
      const q = searchSender.toLowerCase()
      result = result.filter(l => (l.email_from ?? '').toLowerCase().includes(q))
    }

    // 主旨搜尋
    if (searchSubject.trim()) {
      const q = searchSubject.toLowerCase()
      result = result.filter(l => (l.email_subject ?? '').toLowerCase().includes(q))
    }

    // 日期區間
    if (dateFrom) result = result.filter(l => l.email_date && l.email_date >= dateFrom)
    if (dateTo)   result = result.filter(l => l.email_date && l.email_date <= dateTo + 'T23:59:59')

    // 排序
    result.sort((a, b) => {
      if (sortBy === 'date_desc') return (b.email_date ?? '').localeCompare(a.email_date ?? '')
      if (sortBy === 'date_asc')  return (a.email_date ?? '').localeCompare(b.email_date ?? '')
      if (sortBy === 'status')    return (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
      if (sortBy === 'sender_az') return (a.email_from ?? '').localeCompare(b.email_from ?? '')
      return 0
    })

    return result
  }, [logs, activeTab, readFilter, searchSender, searchSubject, dateFrom, dateTo, sortBy])

  // ── 分頁 ──
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize))
  const pagedLogs  = filteredLogs.slice((page - 1) * pageSize, page * pageSize)

  // ── tab 計數 ──
  const tabCount = useMemo(() => {
    const counts: Record<string, number> = { '全部': logs.length }
    STATUS_TABS.slice(1).forEach(s => { counts[s] = logs.filter(l => l.status === s).length })
    return counts
  }, [logs])

  const unreadCount = useMemo(() => logs.filter(isUnread).length, [logs])

  function handleConnect() { window.location.href = emailAPI.getOAuthUrl() }

  async function handleDisconnect() {
    if (!confirm('確定要解除 Gmail 綁定嗎？')) return
    await emailAPI.deleteSettings()
    setSettings(null); setLogs([])
    showToast('已解除綁定')
  }

  async function handleSync() {
    setSyncing(true); setSyncMsg('')
    try {
      const result = await emailAPI.syncEmails()
      setSyncMsg(result.message)
      await loadData()
    } catch (e: unknown) {
      setSyncMsg((e as { detail?: string })?.detail ?? '收信失敗')
    }
    setSyncing(false)
  }

  async function handleConfirm(
    logId: string,
    data: { product_name?: string; material?: string; processes?: string; quantity?: number; notes?: string }
  ) {
    try {
      const result = await emailAPI.confirmLog(logId, data)
      showToast(result.message)
      setConfirmLog(null)
      await loadData()

      const params = new URLSearchParams()
      if (data.product_name) params.set('product_name', data.product_name)
      if (data.material)     params.set('material', data.material)
      if (data.quantity)     params.set('quantity', String(data.quantity))
      if (data.processes)    params.set('processes', data.processes)

      const logData = logs.find(l => l.id === logId)
      const p = logData?.parsed_rfq
      if (p?.length_mm)      params.set('length_mm', String(p.length_mm))
      if (p?.width_mm)       params.set('width_mm',  String(p.width_mm))
      if (p?.height_mm)      params.set('height_mm', String(p.height_mm))
      if (p?.surface_finish) params.set('surface_finish', p.surface_finish)

      if (!data.processes && p?.drawing_analysis) {
        const da = p.drawing_analysis as Record<string, unknown>
        const est = da?.estimated_processes
        if (Array.isArray(est) && est.length > 0) params.set('processes', (est as string[]).join(', '))
      }

      params.set('email_log_id', logId)
      if ((logData?.attachments?.length ?? 0) > 0) params.set('has_attachments', 'true')
      router.push(`/quote?${params.toString()}`)
    } catch (e: unknown) {
      showToast((e as { detail?: string })?.detail ?? '建立 RFQ 失敗')
    }
  }

  async function handleIgnore(logId: string) {
    if (!confirm('確定忽略此封信件？')) return
    await emailAPI.ignoreLog(logId)
    await loadData()
  }

  function clearFilters() {
    setSearchSender(''); setSearchSubject('')
    setDateFrom(''); setDateTo('')
    setReadFilter('all'); setActiveTab('全部')
    setSortBy('date_desc')
  }

  const hasActiveFilters = searchSender || searchSubject || dateFrom || dateTo || readFilter !== 'all'

  return (
    <div className="min-h-screen bg-steel-950">
      <TopNav user={user} />

      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-steel-700 text-white px-4 py-2 rounded-xl shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      {confirmLog && (
        <ConfirmModal log={confirmLog} onClose={() => setConfirmLog(null)} onConfirm={handleConfirm} />
      )}

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <h1 className="text-white text-2xl font-bold">系統設定</h1>

        {/* Gmail 綁定卡片 */}
        <section className="bg-steel-800 border border-steel-700 rounded-2xl p-6">
          <h2 className="text-white font-semibold text-lg mb-4">Gmail 信箱監聽</h2>

          {loading ? (
            <p className="text-steel-400 text-sm">載入中…</p>
          ) : settings ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 bg-green-500/10 border border-green-500/30 rounded-xl p-4">
                <div className="w-2.5 h-2.5 bg-green-400 rounded-full shrink-0" />
                <div className="flex-1">
                  <p className="text-green-300 font-medium">{settings.email_address}</p>
                  <p className="text-steel-400 text-xs mt-0.5">
                    綁定時間：{new Date(settings.created_at).toLocaleDateString('zh-TW')}
                  </p>
                </div>
                <button onClick={handleDisconnect} className="text-red-400 hover:text-red-300 text-sm transition-colors">
                  解除綁定
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={handleSync} disabled={syncing}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold rounded-xl text-sm transition-colors">
                  {syncing ? '收信中…' : '立即收信'}
                </button>
                {syncMsg && <span className="text-steel-300 text-sm">{syncMsg}</span>}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-steel-400 text-sm">
                綁定 Gmail 後，系統可自動監聽詢價信件並用 AI 清洗內容，快速建立 RFQ。
              </p>
              <button onClick={handleConnect}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl text-sm transition-colors">
                連結 Gmail 帳號
              </button>
              <p className="text-steel-500 text-xs">* 僅申請 gmail.readonly 讀取權限，不會發送或刪除任何信件。</p>
            </div>
          )}
        </section>

        {/* 信件列表（合併） */}
        {logs.length > 0 && (
          <section className="bg-steel-800 border border-steel-700 rounded-2xl overflow-hidden">

            {/* 標題列 */}
            <div className="px-6 py-4 border-b border-steel-700 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="text-white font-semibold">信件記錄</h2>
                <span className="text-steel-400 text-sm">
                  共 {filteredLogs.length} 筆
                  {unreadCount > 0 && (
                    <span className="ml-2 bg-blue-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                      {unreadCount} 未讀
                    </span>
                  )}
                </span>
              </div>
              <button
                onClick={() => exportCSV(filteredLogs)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-steel-700 hover:bg-steel-600 text-steel-200 rounded-lg text-xs transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                匯出 CSV
              </button>
            </div>

            {/* 狀態 Tabs */}
            <div className="px-6 pt-4 flex gap-1 flex-wrap">
              {STATUS_TABS.map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    activeTab === tab
                      ? 'bg-amber-500 text-black'
                      : 'bg-steel-700 text-steel-300 hover:bg-steel-600'
                  }`}>
                  {tab}
                  {tabCount[tab] > 0 && (
                    <span className={`ml-1.5 text-xs ${activeTab === tab ? 'text-black/70' : 'text-steel-500'}`}>
                      {tabCount[tab]}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* 篩選列 */}
            <div className="px-6 py-3 space-y-2">
              <div className="flex gap-2 flex-wrap">
                {/* 已讀 / 未讀 */}
                <select value={readFilter} onChange={e => setReadFilter(e.target.value as typeof readFilter)}
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400">
                  <option value="all">全部已讀/未讀</option>
                  <option value="unread">未讀</option>
                  <option value="read">已讀</option>
                </select>

                {/* 排序 */}
                <select value={sortBy} onChange={e => setSortBy(e.target.value as SortOption)}
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400">
                  {SORT_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>

                {/* 寄件人搜尋 */}
                <input
                  value={searchSender}
                  onChange={e => setSearchSender(e.target.value)}
                  placeholder="搜尋寄件人…"
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400 w-36"
                />

                {/* 主旨搜尋 */}
                <input
                  value={searchSubject}
                  onChange={e => setSearchSubject(e.target.value)}
                  placeholder="搜尋主旨…"
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400 w-36"
                />

                {/* 日期區間 */}
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400" />
                <span className="text-steel-500 text-xs self-center">—</span>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400" />

                {/* 清除篩選 */}
                {hasActiveFilters && (
                  <button onClick={clearFilters}
                    className="px-3 py-1.5 bg-red-500/20 text-red-300 border border-red-500/30 rounded-lg text-xs hover:bg-red-500/30 transition-colors">
                    清除篩選
                  </button>
                )}
              </div>
            </div>

            {/* 列表 */}
            {pagedLogs.length === 0 ? (
              <div className="px-6 py-12 text-center text-steel-400 text-sm">
                {hasActiveFilters ? '找不到符合條件的信件' : '目前沒有信件記錄'}
              </div>
            ) : (
              <div className="divide-y divide-steel-700/60">
                {pagedLogs.map(log => {
                  const unread = isUnread(log)
                  const isPending = log.status === '收到' || log.status === '已清洗'
                  return (
                    <div key={log.id}
                      className={`px-6 py-4 hover:bg-steel-750 transition-colors ${unread ? 'border-l-2 border-blue-500' : ''}`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <StatusBadge status={log.status} />
                            {unread && (
                              <span className="w-1.5 h-1.5 bg-blue-400 rounded-full shrink-0" title="未讀" />
                            )}
                            <span className={`text-sm truncate ${unread ? 'text-white font-semibold' : 'text-steel-200 font-medium'}`}>
                              {log.email_subject || '（無主旨）'}
                            </span>
                            {log.attachments && log.attachments.length > 0 && (
                              <span className="text-xs bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded-full shrink-0">
                                {log.attachments.length} 附件
                              </span>
                            )}
                          </div>
                          <p className="text-steel-400 text-xs mb-1.5">
                            {log.email_from} · {log.email_date
                              ? new Date(log.email_date).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })
                              : '—'}
                          </p>
                          {log.parsed_rfq && (
                            <div className="text-xs text-steel-400 flex flex-wrap gap-x-4 gap-y-0.5">
                              {log.parsed_rfq.product_name && <span>品名：<span className="text-steel-300">{log.parsed_rfq.product_name}</span></span>}
                              {log.parsed_rfq.material     && <span>材質：<span className="text-steel-300">{log.parsed_rfq.material}</span></span>}
                              {log.parsed_rfq.quantity     && <span>數量：<span className="text-steel-300">{log.parsed_rfq.quantity}</span></span>}
                              {log.parsed_rfq.processes    && <span>加工：<span className="text-steel-300">{log.parsed_rfq.processes}</span></span>}
                            </div>
                          )}
                        </div>
                        {isPending && (
                          <div className="flex flex-col gap-2 shrink-0">
                            <button onClick={() => setConfirmLog(log)}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-xs transition-colors">
                              建立 RFQ
                            </button>
                            <button onClick={() => handleIgnore(log.id)}
                              className="px-3 py-1.5 bg-steel-700 hover:bg-steel-600 text-steel-300 rounded-lg text-xs transition-colors">
                              忽略
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* 分頁列 */}
            <div className="px-6 py-4 border-t border-steel-700 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-steel-400 text-xs">
                <span>每頁顯示</span>
                <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }}
                  className="bg-steel-700 border border-steel-600 text-steel-200 text-xs rounded-lg px-2 py-1 focus:outline-none focus:border-amber-400">
                  {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n} 筆</option>)}
                </select>
                <span>共 {filteredLogs.length} 筆</span>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button disabled={page === 1} onClick={() => setPage(1)}
                    className="px-2 py-1 rounded text-xs bg-steel-700 text-steel-300 hover:bg-steel-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    «
                  </button>
                  <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                    className="px-2 py-1 rounded text-xs bg-steel-700 text-steel-300 hover:bg-steel-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    ‹
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const start = Math.max(1, Math.min(page - 2, totalPages - 4))
                    const p = start + i
                    if (p > totalPages) return null
                    return (
                      <button key={p} onClick={() => setPage(p)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                          p === page
                            ? 'bg-amber-500 text-black font-bold'
                            : 'bg-steel-700 text-steel-300 hover:bg-steel-600'
                        }`}>
                        {p}
                      </button>
                    )
                  })}
                  <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)}
                    className="px-2 py-1 rounded text-xs bg-steel-700 text-steel-300 hover:bg-steel-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    ›
                  </button>
                  <button disabled={page === totalPages} onClick={() => setPage(totalPages)}
                    className="px-2 py-1 rounded text-xs bg-steel-700 text-steel-300 hover:bg-steel-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    »
                  </button>
                </div>
              )}
            </div>

          </section>
        )}
      </main>
    </div>
  )
}
