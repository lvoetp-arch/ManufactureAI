'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import TopNav from '@/components/TopNav'
import { rfqAPI, emailAPI, TokenStorage } from '@/lib/api'
import type { AuthResponse, RFQItem, EmailLog, RFQConfirm } from '@/types'

const STATUS_COLOR: Record<string, string> = {
  '草稿':   'bg-steel-600/40 text-steel-300',
  '待處理': 'bg-blue-500/20 text-blue-300',
  '報價中': 'bg-amber-500/20 text-amber-300',
  '已報價': 'bg-green-500/20 text-green-300',
  '已結單': 'bg-steel-700 text-steel-500',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLOR[status] ?? 'bg-steel-700 text-steel-400'}`}>
      {status}
    </span>
  )
}

function DraftConfirmModal({
  log, onClose, onConfirm,
}: {
  log: EmailLog
  onClose: () => void
  onConfirm: (logId: string, data: RFQConfirm) => Promise<void>
}) {
  const p = log.parsed_rfq ?? {}
  const hasAttachments = (log.attachments?.length ?? 0) > 0
  const [form, setForm] = useState({
    product_name: p.product_name ?? log.email_subject ?? '',
    material:     p.material ?? '',
    processes:    p.processes ?? '',
    quantity:     String(p.quantity ?? ''),
    notes:        p.notes ?? '',
  })
  const [loading, setLoading] = useState(false)

  async function submit() {
    setLoading(true)
    await onConfirm(log.id, { ...form, quantity: form.quantity ? parseInt(form.quantity) : undefined })
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-steel-800 border border-steel-700 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-steel-700 shrink-0">
          <h2 className="text-white font-bold text-lg">確認轉為正式 RFQ</h2>
          <p className="text-steel-400 text-sm mt-1 truncate">來源：{log.email_from}</p>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {(p.surface_finish || p.dimensions) ? (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200 space-y-0.5">
              <p className="font-semibold text-amber-300 mb-1">AI 額外萃取資訊</p>
              {p.surface_finish && <p>表面處理：{p.surface_finish}</p>}
              {p.dimensions     && <p>尺寸描述：{p.dimensions}</p>}
            </div>
          ) : null}

          {hasAttachments && (
            <div className="bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-2.5 text-xs text-green-300">
              ✅ 含 {log.attachments!.length} 個附件，確認後進入報價頁時將<strong className="text-green-200">自動帶入</strong>，無需手動上傳
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {([
              { key: 'product_name', label: '品名 *', span: 2, type: 'text',     placeholder: '' },
              { key: 'material',     label: '材質',    span: 1, type: 'text',     placeholder: '例：鋁合金 6061' },
              { key: 'quantity',     label: '數量',    span: 1, type: 'number',   placeholder: '' },
              { key: 'processes',    label: '加工方式', span: 2, type: 'text',    placeholder: '例：CNC 車削, 鑽孔' },
              { key: 'notes',        label: '備註',    span: 2, type: 'textarea', placeholder: '' },
            ] as const).map(f => (
              <label key={f.key} className={`flex flex-col gap-1 col-span-${f.span}`}>
                <span className="text-steel-400 text-xs">{f.label}</span>
                {f.type === 'textarea' ? (
                  <textarea rows={2}
                    className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400 resize-none"
                    value={form[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input type={f.type} placeholder={f.placeholder}
                    className="bg-steel-700 border border-steel-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-400"
                    value={form[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
          </div>
        </div>
        <div className="p-6 pt-0 flex gap-3 shrink-0">
          <button onClick={onClose} className="flex-1 py-2 bg-steel-700 hover:bg-steel-600 text-steel-200 rounded-xl text-sm transition-colors">
            取消
          </button>
          <button onClick={submit} disabled={loading || !form.product_name}
            className="flex-1 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-xl text-sm transition-colors">
            {loading ? '建立中…' : '確認建立'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function RFQPage() {
  const router = useRouter()
  const [user,       setUser]       = useState<AuthResponse['user'] | null>(null)
  const [rfqs,       setRfqs]       = useState<RFQItem[]>([])
  const [draftLogs,  setDraftLogs]  = useState<EmailLog[]>([])
  const [loading,    setLoading]    = useState(true)
  const [activeTab,  setActiveTab]  = useState<'pending' | 'all'>('pending')
  const [confirmLog, setConfirmLog] = useState<EmailLog | null>(null)
  const [toast,      setToast]      = useState('')

  useEffect(() => {
    const u = TokenStorage.getUser()
    if (!u) { router.push('/login'); return }
    setUser(u)
    loadAll()
  }, [])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function loadAll() {
    setLoading(true)
    const [rfqList, logList] = await Promise.all([
      rfqAPI.list().catch(() => [] as RFQItem[]),
      emailAPI.getLogs().catch(() => [] as EmailLog[]),
    ])
    setRfqs(rfqList)
    setDraftLogs(logList.filter(l => l.status === '已清洗' || l.status === '收到'))
    setLoading(false)
  }

  async function handleConfirm(logId: string, data: RFQConfirm) {
    try {
      const result = await emailAPI.confirmLog(logId, data)
      showToast(result.message)
      setConfirmLog(null)
      await loadAll()

      const params = new URLSearchParams()
      if (data.product_name) params.set('product_name', data.product_name)
      if (data.material)     params.set('material', data.material)
      if (data.quantity)     params.set('quantity', String(data.quantity))
      if (data.processes)    params.set('processes', data.processes)

      const logData = draftLogs.find(l => l.id === logId)
      const p = logData?.parsed_rfq
      if (p?.length_mm) params.set('length_mm', String(p.length_mm))
      if (p?.width_mm)  params.set('width_mm',  String(p.width_mm))
      if (p?.height_mm) params.set('height_mm', String(p.height_mm))

      // ★ 帶 email_log_id，讓報價頁後端直接從 Storage 抓附件
      params.set('email_log_id', logId)
      const hasAtt = (logData?.attachments?.length ?? 0) > 0
      if (hasAtt) params.set('has_attachments', 'true')

      router.push(`/quote?${params.toString()}`)
    } catch (e: any) {
      showToast(e?.detail ?? '建立 RFQ 失敗')
    }
  }

  async function handleIgnore(logId: string) {
    if (!confirm('確定忽略此封信件？')) return
    await emailAPI.ignoreLog(logId)
    await loadAll()
  }

  const pendingRfqs = rfqs.filter(r => r.status === '待處理')
  const displayRfqs = activeTab === 'pending' ? pendingRfqs : rfqs

  return (
    <div className="min-h-screen bg-steel-950">
      <TopNav user={user} />

      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-steel-700 text-white px-4 py-2 rounded-xl shadow-lg text-sm">
          {toast}
        </div>
      )}

      {confirmLog && (
        <DraftConfirmModal
          log={confirmLog}
          onClose={() => setConfirmLog(null)}
          onConfirm={handleConfirm}
        />
      )}

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-white text-2xl font-bold">詢價管理</h1>
            <p className="text-steel-400 text-sm mt-0.5">管理所有詢價與 Email 草稿</p>
          </div>
        </div>

        {draftLogs.length > 0 && (
          <section className="bg-amber-500/10 border border-amber-500/30 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-amber-500/20 flex items-center gap-3">
              <span className="text-amber-300 text-lg">📧</span>
              <h2 className="text-amber-200 font-semibold">Email 草稿待確認</h2>
              <span className="bg-amber-500 text-black text-xs font-bold px-2 py-0.5 rounded-full">
                {draftLogs.length}
              </span>
              <span className="ml-auto text-amber-400 text-xs">
                AI 已清洗，請人工確認後轉為正式 RFQ
              </span>
            </div>
            <div className="divide-y divide-amber-500/10">
              {draftLogs.map(log => (
                <div key={log.id} className="px-6 py-4 flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium text-sm truncate mb-1">
                      {log.email_subject || '（無主旨）'}
                    </p>
                    <p className="text-steel-400 text-xs mb-2">
                      {log.email_from} ·{' '}
                      {log.email_date ? new Date(log.email_date).toLocaleDateString('zh-TW') : '—'}
                    </p>
                    {log.parsed_rfq && (
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-amber-200/80">
                        {log.parsed_rfq.product_name && <span>品名：{log.parsed_rfq.product_name}</span>}
                        {log.parsed_rfq.material     && <span>材質：{log.parsed_rfq.material}</span>}
                        {log.parsed_rfq.quantity     && <span>數量：{log.parsed_rfq.quantity}</span>}
                        {log.parsed_rfq.processes    && <span>加工：{log.parsed_rfq.processes}</span>}
                      </div>
                    )}
                    {(log.attachments?.length ?? 0) > 0 && (
                      <div className="mt-1.5">
                        <span className="text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full">
                          📎 {log.attachments!.length} 個附件（報價時自動帶入）
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => setConfirmLog(log)}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs transition-colors"
                    >
                      確認建立
                    </button>
                    <button
                      onClick={() => handleIgnore(log.id)}
                      className="px-3 py-1.5 bg-steel-700 hover:bg-steel-600 text-steel-300 rounded-lg text-xs transition-colors"
                    >
                      忽略
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-steel-800 border border-steel-700 rounded-2xl overflow-hidden">
          <div className="px-6 py-3 border-b border-steel-700 flex items-center gap-4">
            {([
              { key: 'pending', label: `待處理 (${pendingRfqs.length})` },
              { key: 'all',     label: `全部 (${rfqs.length})` },
            ] as const).map(tab => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? 'text-amber-400 border-amber-400'
                    : 'text-steel-400 border-transparent hover:text-steel-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-16 text-center text-steel-400">載入中…</div>
          ) : displayRfqs.length === 0 ? (
            <div className="py-16 text-center text-steel-400">
              <p className="text-4xl mb-3">📋</p>
              <p>{activeTab === 'pending' ? '目前沒有待處理的詢價' : '尚無詢價記錄'}</p>
            </div>
          ) : (
            <div className="divide-y divide-steel-700">
              {displayRfqs.map(rfq => (
                <div key={rfq.id}
                  className="px-6 py-4 flex items-center gap-4 hover:bg-steel-750 transition-colors cursor-pointer"
                  onClick={() => router.push(`/quote?rfq=${rfq.id}`)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge status={rfq.status} />
                      <span className="text-white font-medium text-sm truncate">
                        {rfq.product_name || rfq.part_name || '未命名品項'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-steel-400">
                      {rfq.material  && <span>材質：{rfq.material}</span>}
                      {rfq.quantity  && <span>數量：{rfq.quantity}</span>}
                      {(rfq.process || rfq.processes) && (
                        <span>加工：{rfq.process ?? rfq.processes}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {rfq.unit_price ? (
                      <p className="text-amber-400 font-semibold text-sm">
                        NT${rfq.unit_price.toLocaleString()} / 件
                      </p>
                    ) : null}
                    <p className="text-steel-500 text-xs mt-0.5">
                      {new Date(rfq.created_at).toLocaleDateString('zh-TW')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
