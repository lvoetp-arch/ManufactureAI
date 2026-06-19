'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import TopNav from '@/components/TopNav'
import { emailAPI, TokenStorage } from '@/lib/api'
import type { AuthResponse, EmailSettings, EmailLog, EmailAttachment } from '@/types'

// ── 狀態徽章 ─────────────────────────────────────────────────────────────────
const STATUS_BADGE: Record<string, string> = {
  '收到':    'bg-blue-500/20 text-blue-300',
  '已清洗':  'bg-amber-500/20 text-amber-300',
  '已建RFQ': 'bg-green-500/20 text-green-300',
  '已忽略':  'bg-steel-700 text-steel-400',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[status] ?? 'bg-steel-700 text-steel-400'}`}>
      {status}
    </span>
  )
}

// ── 附件圖示 ─────────────────────────────────────────────────────────────────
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

// ── 附件列表區塊 ─────────────────────────────────────────────────────────────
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
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 hover:text-amber-300 text-xs transition-colors"
                  >
                    開檔
                  </a>
                )}
              </div>

              {/* 圖紙 AI 分析 */}
              {att.type !== 'step' && hasAnalysis && (
                <div className="mt-2 text-xs text-steel-300 space-y-0.5">
                  {(a.part_type as string) && <p>零件類型：{a.part_type as string}</p>}
                  {(a.complexity as string) && (
                    <p>複雜度：
                      <span className={
                        (a.complexity as string) === 'low' ? 'text-green-400' :
                        (a.complexity as string) === 'high' ? 'text-red-400' : 'text-amber-400'
                      }>
                        {a.complexity as string}
                      </span>
                    </p>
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

              {/* STEP AI 分析 */}
              {att.type === 'step' && hasAnalysis && (
                <div className="mt-2 text-xs text-steel-300 space-y-0.5">
                  {dims.length != null && (
                    <p>尺寸：{dims.length} x {dims.width} x {dims.height} mm</p>
                  )}
                  {(a.volume_mm3 as number) != null && (
                    <p>體積：{((a.volume_mm3 as number) / 1000).toFixed(2)} cm3</p>
                  )}
                  {(a.hole_count as number) > 0 && (
                    <p>偵測圓孔：{a.hole_count as number} 個</p>
                  )}
                  {(a.parsed_by as string) && (
                    <p className="text-steel-500">解析工具：{a.parsed_by as string}</p>
                  )}
                </div>
              )}

              {/* Gemini 暫時跳過的提示 */}
              {(a as any).skipped && (
                <p className="mt-1 text-xs text-amber-400">⚠️ {(a as any).reason}</p>
              )}
              {(a.error as string) && (
                <p className="mt-1 text-xs text-red-400">AI 分析失敗：{a.error as string}</p>
              )}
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
          <p className="text-steel-400 text-sm mt-1 truncate">
            信件：{log.email_subject}
          </p>
        </div>

        {/* 可滾動內容區 */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* AI 清洗結果顯示 */}
          {log.parsed_rfq && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-sm text-amber-200 space-y-0.5">
              <p className="font-semibold text-amber-300 mb-1">AI 清洗結果（可修改）</p>
              {p.surface_finish    && <p>表面處理：{p.surface_finish}</p>}
              {p.dimensions        && <p>尺寸：{p.dimensions}</p>}
              {p.tolerance_class   && <p>公差等級：{p.tolerance_class}</p>}
              {p.surface_roughness && <p>表面粗糙度：{p.surface_roughness}</p>}
            </div>
          )}

          {/* 附件區塊（有附件時顯示自動帶入提示） */}
          {hasAttachments && (
            <>
              <div className="bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-2.5 text-xs text-green-300">
                ✅ 此信件含 {log.attachments!.length} 個附件，確認後進入報價頁時將<strong className="text-green-200">自動帶入</strong>，無需手動上傳
              </div>
              <AttachmentSection attachments={log.attachments!} />
            </>
          )}

          {/* 表單欄位 */}
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">品名 *</span>
              <input
                className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.product_name}
                onChange={e => setForm(f => ({ ...f, product_name: e.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-steel-400 text-xs">材質</span>
              <input
                className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.material}
                onChange={e => setForm(f => ({ ...f, material: e.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-steel-400 text-xs">數量</span>
              <input
                type="number"
                className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.quantity}
                onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">加工方式</span>
              <input
                className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                value={form.processes}
                placeholder="例：CNC 車削, 鑽孔"
                onChange={e => setForm(f => ({ ...f, processes: e.target.value }))}
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-steel-400 text-xs">備註</span>
              <textarea
                rows={2}
                className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400 resize-none"
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              />
            </label>
          </div>
        </div>

        <div className="p-6 pt-0 flex gap-3 shrink-0">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-steel-700 hover:bg-steel-600 text-steel-200 rounded-xl text-sm transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading || !form.product_name}
            className="flex-1 px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold rounded-xl text-sm transition-colors"
          >
            {loading ? '建立中…' : '確認建立 RFQ'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── 主頁面 ───────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const router = useRouter()
  const [user, setUser]               = useState<AuthResponse['user'] | null>(null)
  const [settings, setSettings]       = useState<EmailSettings | null>(null)
  const [logs, setLogs]               = useState<EmailLog[]>([])
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [syncing, setSyncing]         = useState(false)
  const [syncMsg, setSyncMsg]         = useState('')
  const [confirmLog, setConfirmLog]   = useState<EmailLog | null>(null)
  const [toast, setToast]             = useState('')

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

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function loadData() {
    setLoadingSettings(true)
    const [s, l] = await Promise.all([
      emailAPI.getSettings(),
      emailAPI.getLogs(),
    ])
    setSettings(s)
    setLogs(l)
    setLoadingSettings(false)
  }

  function handleConnect() {
    window.location.href = emailAPI.getOAuthUrl()
  }

  async function handleDisconnect() {
    if (!confirm('確定要解除 Gmail 綁定嗎？')) return
    await emailAPI.deleteSettings()
    setSettings(null)
    setLogs([])
    showToast('已解除綁定')
  }

  async function handleSync() {
    setSyncing(true)
    setSyncMsg('')
    try {
      const result = await emailAPI.syncEmails()
      setSyncMsg(result.message)
      await loadData()
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setSyncMsg(err?.detail ?? '收信失敗')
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

      // ★ 確認建立後跳到 AI 報價頁面
      // 帶入 email_log_id，後端直接從 Storage 抓附件（不走前端 file input）
      const params = new URLSearchParams()
      if (data.product_name) params.set('product_name', data.product_name)
      if (data.material)     params.set('material', data.material)
      if (data.quantity)     params.set('quantity', String(data.quantity))
      if (data.processes)    params.set('processes', data.processes)

      // 尺寸從 parsed_rfq 帶入
      const logData = logs.find(l => l.id === logId)
      const p = logData?.parsed_rfq
      if (p?.length_mm)      params.set('length_mm', String(p.length_mm))
      if (p?.width_mm)       params.set('width_mm',  String(p.width_mm))
      if (p?.height_mm)      params.set('height_mm', String(p.height_mm))
      if (p?.surface_finish) params.set('surface_finish', p.surface_finish)

      // 圖紙 AI 建議製程（若信件內文沒有寫加工方式）
      if (!data.processes && p?.drawing_analysis) {
        const da = p.drawing_analysis as Record<string, unknown>
        const est = da?.estimated_processes
        if (Array.isArray(est) && est.length > 0) {
          params.set('processes', (est as string[]).join(', '))
        }
      }

      // ★ 帶入 email_log_id，讓報價頁後端自動抓附件
      params.set('email_log_id', logId)
      const hasAtt = (logData?.attachments?.length ?? 0) > 0
      if (hasAtt) params.set('has_attachments', 'true')

      router.push(`/quote?${params.toString()}`)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      showToast(err?.detail ?? '建立 RFQ 失敗')
    }
  }

  async function handleIgnore(logId: string) {
    if (!confirm('確定忽略此封信件？')) return
    await emailAPI.ignoreLog(logId)
    await loadData()
  }

  const pendingLogs = logs.filter(l => l.status === '收到' || l.status === '已清洗')
  const doneLogs    = logs.filter(l => l.status === '已建RFQ' || l.status === '已忽略')

  return (
    <div className="min-h-screen bg-steel-950">
      <TopNav user={user} />

      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-steel-700 text-white px-4 py-2 rounded-xl shadow-lg text-sm">
          {toast}
        </div>
      )}

      {confirmLog && (
        <ConfirmModal
          log={confirmLog}
          onClose={() => setConfirmLog(null)}
          onConfirm={handleConfirm}
        />
      )}

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-8">
        <h1 className="text-white text-2xl font-bold">系統設定</h1>

        {/* Gmail 綁定卡片 */}
        <section className="bg-steel-800 border border-steel-700 rounded-2xl p-6">
          <h2 className="text-white font-semibold text-lg mb-4">
            Gmail 信箱監聽
          </h2>

          {loadingSettings ? (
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
                <button
                  onClick={handleDisconnect}
                  className="text-red-400 hover:text-red-300 text-sm transition-colors"
                >
                  解除綁定
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleSync}
                  disabled={syncing}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold rounded-xl text-sm transition-colors"
                >
                  {syncing ? '收信中…' : '立即收信'}
                </button>
                {syncMsg && (
                  <span className="text-steel-300 text-sm">{syncMsg}</span>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-steel-400 text-sm">
                綁定 Gmail 後，系統可自動監聽詢價信件並用 AI 清洗內容，快速建立 RFQ。
              </p>
              <button
                onClick={handleConnect}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl text-sm transition-colors flex items-center gap-2"
              >
                <span>連結 Gmail 帳號</span>
              </button>
              <p className="text-steel-500 text-xs">
                * 僅申請 gmail.readonly 讀取權限，不會發送或刪除任何信件。
              </p>
            </div>
          )}
        </section>

        {/* 待處理信件 */}
        {pendingLogs.length > 0 && (
          <section className="bg-steel-800 border border-steel-700 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-steel-700 flex items-center justify-between">
              <h2 className="text-white font-semibold">
                待處理信件
                <span className="ml-2 bg-amber-500 text-black text-xs font-bold px-2 py-0.5 rounded-full">
                  {pendingLogs.length}
                </span>
              </h2>
            </div>
            <div className="divide-y divide-steel-700">
              {pendingLogs.map(log => (
                <div key={log.id} className="px-6 py-4 hover:bg-steel-750 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <StatusBadge status={log.status} />
                        <span className="text-white font-medium text-sm truncate">
                          {log.email_subject || '（無主旨）'}
                        </span>
                        {/* 附件數量 badge */}
                        {log.attachments && log.attachments.length > 0 && (
                          <span className="text-xs bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded-full shrink-0">
                            {log.attachments.length} 附件
                          </span>
                        )}
                      </div>
                      <p className="text-steel-400 text-xs mb-2">
                        {log.email_from} · {log.email_date ? new Date(log.email_date).toLocaleDateString('zh-TW') : '—'}
                      </p>
                      {log.parsed_rfq && (
                        <div className="text-xs text-steel-300 flex flex-wrap gap-x-4 gap-y-0.5">
                          {log.parsed_rfq.product_name && <span>品名：{log.parsed_rfq.product_name}</span>}
                          {log.parsed_rfq.material     && <span>材質：{log.parsed_rfq.material}</span>}
                          {log.parsed_rfq.quantity     && <span>數量：{log.parsed_rfq.quantity}</span>}
                          {log.parsed_rfq.processes    && <span>加工：{log.parsed_rfq.processes}</span>}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        onClick={() => setConfirmLog(log)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-xs transition-colors"
                      >
                        建立 RFQ
                      </button>
                      <button
                        onClick={() => handleIgnore(log.id)}
                        className="px-3 py-1.5 bg-steel-700 hover:bg-steel-600 text-steel-300 rounded-lg text-xs transition-colors"
                      >
                        忽略
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 歷史記錄 */}
        {doneLogs.length > 0 && (
          <section className="bg-steel-800 border border-steel-700 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-steel-700">
              <h2 className="text-white font-semibold text-sm">歷史信件記錄</h2>
            </div>
            <div className="divide-y divide-steel-700">
              {doneLogs.slice(0, 10).map(log => (
                <div key={log.id} className="px-6 py-3 flex items-center gap-3">
                  <StatusBadge status={log.status} />
                  <span className="flex-1 text-steel-300 text-sm truncate">
                    {log.email_subject || '（無主旨）'}
                  </span>
                  {log.attachments && log.attachments.length > 0 && (
                    <span className="text-xs text-purple-400">{log.attachments.length} 附件</span>
                  )}
                  <span className="text-steel-500 text-xs">
                    {log.email_date ? new Date(log.email_date).toLocaleDateString('zh-TW') : '—'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
