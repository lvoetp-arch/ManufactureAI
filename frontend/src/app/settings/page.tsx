'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { emailAPI, TokenStorage } from '@/lib/api'
import AppShell from '@/components/AppShell'
import type { AuthResponse, EmailSettings, EmailLog, EmailAttachment, RFQConfirm } from '@/types'

const STATUS_BADGE: Record<string, string> = {
  '收到':    'bg-blue-100 text-blue-700',
  '已清洗':  'bg-amber-100 text-amber-700',
  '已確認':  'bg-green-100 text-green-700',
  '已建RFQ': 'bg-green-100 text-green-700',
  '已忽略':  'bg-steel-100 text-steel-500',
  '錯誤':    'bg-red-100 text-red-700',
}

const CAN_ACT_STATUSES = ['收到', '已清洗']
const IS_RFQ_STATUSES  = ['已建RFQ', '已確認']

function rfqValueStr(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

export default function SettingsPage() {
  const router = useRouter()

  const [user,    setUser]    = useState<AuthResponse['user'] | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab,     setTab]     = useState<'email' | 'logs'>('email')

  const [settings, setSettings] = useState<EmailSettings | null>(null)
  const [syncing,  setSyncing]  = useState(false)
  const [syncMsg,  setSyncMsg]  = useState('')

  const [logs,        setLogs]        = useState<EmailLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logsError,   setLogsError]   = useState('')

  const [attLog,  setAttLog]  = useState<EmailLog | null>(null)
  const [attList, setAttList] = useState<EmailAttachment[]>([])
  const [attLoad, setAttLoad] = useState(false)

  const [confirmLog,    setConfirmLog]    = useState<EmailLog | null>(null)
  const [confirmFields, setConfirmFields] = useState<RFQConfirm>({})
  const [confirming,    setConfirming]    = useState(false)
  const [confirmMsg,    setConfirmMsg]    = useState('')

  const [page,          setPage]          = useState(1)
  const [filterStatus,  setFilterStatus]  = useState('')
  const [filterProcess, setFilterProcess] = useState<'' | 'processed' | 'unprocessed'>('')
  const [searchSender,  setSearchSender]  = useState('')
  const [searchSubject, setSearchSubject] = useState('')
  const [dateSort,      setDateSort]      = useState<'desc' | 'asc'>('desc')
  const PER_PAGE = 20

  useEffect(() => {
    const u = TokenStorage.getUser()
    if (!u) { router.push('/login'); return }
    setUser(u)
    emailAPI.getSettings()
      .then(s => setSettings(s))
      .catch(() => setSettings(null))
      .finally(() => setLoading(false))
  }, [])

  async function loadLogs() {
    setLogsLoading(true); setLogsError('')
    try { setLogs(await emailAPI.getLogs()) }
    catch { setLogsError('無法載入 Email 記錄') }
    finally { setLogsLoading(false) }
  }

  useEffect(() => {
    if (tab === 'logs' && logs.length === 0) loadLogs()
  }, [tab])

  function handleGmailConnect() { window.location.href = emailAPI.getOAuthUrl() }

  async function handleGmailDisconnect() {
    if (!confirm('確定要解除 Gmail 連線？')) return
    try { await emailAPI.deleteSettings(); setSettings(null) }
    catch { alert('解除連線失敗') }
  }

  async function handleSync() {
    setSyncing(true); setSyncMsg('')
    try { const r = await emailAPI.syncEmails(); setSyncMsg(r.message); await loadLogs() }
    catch (e: unknown) { setSyncMsg(`❌ ${(e as { detail?: string })?.detail || '同步失敗'}`) }
    finally { setSyncing(false) }
  }

  async function openAttachments(log: EmailLog) {
    setAttLog(log); setAttList([]); setAttLoad(true)
    try { setAttList(log.attachments ?? []) }
    finally { setAttLoad(false) }
  }

  function openConfirm(log: EmailLog) {
    const p = log.parsed_rfq ?? {}
    setConfirmFields({
      product_name: p.product_name ?? '',
      material:     p.material ?? '',
      processes:    p.processes ?? '',
      quantity:     p.quantity ?? undefined,
      notes:        p.notes ?? '',
    })
    setConfirmMsg('')
    setConfirmLog(log)
  }

  // confirm → 建立 RFQ → 跳 /quote 帶入所有參數
  async function handleConfirm() {
    if (!confirmLog) return
    setConfirming(true); setConfirmMsg('')
    try {
      const res = await emailAPI.confirmLog(confirmLog.id, confirmFields)
      setConfirmMsg('✅ RFQ 已建立，即將跳轉估價…')

      // 組 /quote URL 參數
      const p = res.parsed
      const params = new URLSearchParams()
      params.set('email_log_id', res.email_log_id)
      params.set('rfq_id',       res.rfq_id)
      if (p.product_name)  params.set('product_name', p.product_name)
      if (p.material)      params.set('material',     p.material)
      if (p.quantity)      params.set('quantity',     String(p.quantity))
      if (p.processes)     params.set('processes',    p.processes)
      if (p.length_mm)     params.set('length_mm',    String(p.length_mm))
      if (p.width_mm)      params.set('width_mm',     String(p.width_mm))
      if (p.height_mm)     params.set('height_mm',    String(p.height_mm))
      if (p.surface_finish) params.set('surface_finish', p.surface_finish)
      params.set('has_attachments', String(res.has_attachments))

      await loadLogs()
      setTimeout(() => {
        setConfirmLog(null)
        router.push(`/quote?${params.toString()}`)
      }, 800)
    } catch (e: unknown) {
      setConfirmMsg(`❌ ${(e as { detail?: string })?.detail || '建立失敗'}`)
    } finally { setConfirming(false) }
  }

  async function handleIgnore(logId: string) {
    if (!confirm('確定要忽略這封信件？')) return
    try { await emailAPI.ignoreLog(logId); await loadLogs() }
    catch { alert('操作失敗') }
  }

  function resetFilters() {
    setFilterStatus(''); setFilterProcess('')
    setSearchSender(''); setSearchSubject('')
    setDateSort('desc'); setPage(1)
  }

  const filtered = useMemo(() => {
    let r = [...logs]
    if (filterStatus) r = r.filter(l => l.status === filterStatus)
    if (filterProcess === 'processed')   r = r.filter(l => IS_RFQ_STATUSES.includes(l.status) || l.status === '已忽略')
    if (filterProcess === 'unprocessed') r = r.filter(l => CAN_ACT_STATUSES.includes(l.status))
    if (searchSender.trim())  { const q = searchSender.trim().toLowerCase();  r = r.filter(l => l.email_from?.toLowerCase().includes(q)) }
    if (searchSubject.trim()) { const q = searchSubject.trim().toLowerCase(); r = r.filter(l => l.email_subject?.toLowerCase().includes(q)) }
    r.sort((a, b) => {
      const da = a.email_date ? new Date(a.email_date).getTime() : 0
      const db = b.email_date ? new Date(b.email_date).getTime() : 0
      return dateSort === 'desc' ? db - da : da - db
    })
    return r
  }, [logs, filterStatus, filterProcess, searchSender, searchSubject, dateSort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const pageLogs   = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const hasFilters = !!(filterStatus || filterProcess || searchSender.trim() || searchSubject.trim())

  if (loading) return (
    <AppShell>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
        <span className="spinner" style={{ color: 'var(--text-sub)' }} />
      </div>
    </AppShell>
  )

  return (
    <AppShell>
      <main className="w-full px-6 py-8">

        <div className="mb-8">
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-main)' }}>帳號設定</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-sub)' }}>{user?.full_name}・{user?.email}</p>
        </div>

        <div className="flex border-b border-steel-200 mb-6">
          {([
            { key: 'email', label: '📧 Email 收件設定' },
            { key: 'logs',  label: '📋 Email 記錄' },
          ] as const).map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setPage(1) }}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.key ? 'border-amber-500 text-amber-600' : 'border-transparent text-steel-500 hover:text-steel-800'
              }`}>{t.label}</button>
          ))}
        </div>

        {/* ══ Tab: Email 設定 ══ */}
        {tab === 'email' && (
          <div className="max-w-xl space-y-6">
            <div className="card p-5">
              <h2 className="font-semibold text-steel-800 mb-3">Gmail 連線狀態</h2>
              {settings ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-lg px-4 py-3 text-sm">
                    <span>✅</span><span>已連線：<strong>{settings.email_address}</strong></span>
                  </div>
                  <button onClick={handleGmailDisconnect}
                    className="px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors">
                    解除 Gmail 連線
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-steel-500 text-sm">尚未連接 Gmail，連接後系統可自動讀取詢價信件。</p>
                  <button onClick={handleGmailConnect}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-steel-200 rounded-lg text-sm font-medium hover:bg-steel-50 transition-colors shadow-sm">
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#EA4335" d="M5.27 9.76L1.29 6.93C2.65 4.07 5.57 2 9 2c2.3 0 4.37.87 5.94 2.28L11.9 7.3C11.12 6.48 10.12 6 9 6c-1.76 0-3.26 1.1-3.73 2.76z"/>
                      <path fill="#34A853" d="M18.63 13.5c-.27.97-.81 1.83-1.55 2.47L20.97 19c1.51-1.62 2.55-3.72 2.94-6.04H12v4h6.5c-.26.71-.6 1.34-1.04 1.88l.01-.01L20.89 22C22.83 20.3 24 17.8 24 15c0-.83-.1-1.63-.28-2.4l-.09-.1H12v4h6.63z"/>
                      <path fill="#4A90D9" d="M5.27 14.24C4.98 13.56 4.83 12.8 4.83 12s.15-1.56.44-2.24L1.29 6.93C.47 8.55 0 10.21 0 12s.47 3.45 1.29 5.07l3.98-2.83z"/>
                      <path fill="#FBBC05" d="M9 18c2.07 0 3.93-.72 5.37-1.92l-3.55-2.76C9.98 13.73 9.52 14 9 14c-1.73 0-3.2-1.06-3.73-2.56L1.29 14.2C2.65 17.07 5.57 18 9 18z"/>
                    </svg>
                    使用 Google 帳號授權
                  </button>
                </div>
              )}
            </div>
            {settings && (
              <div className="card p-5">
                <h2 className="font-semibold text-steel-800 mb-1">手動同步</h2>
                <p className="text-steel-500 text-xs mb-3">立即從 Gmail 拉取最新的詢價信件</p>
                <div className="flex items-center gap-3">
                  <button onClick={handleSync} disabled={syncing} className="btn-accent px-4 py-2 text-sm disabled:opacity-50">
                    {syncing ? '同步中…' : '立即同步'}
                  </button>
                  {syncMsg && <span className="text-sm text-steel-600">{syncMsg}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ Tab: Email 記錄 ══ */}
        {tab === 'logs' && (
          <div className="space-y-3">

            {/* 單行工具列 */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-steel-400 text-xs pointer-events-none">🔍</span>
                <input type="text" placeholder="寄件人" value={searchSender}
                  onChange={e => { setSearchSender(e.target.value); setPage(1) }}
                  className="input-field pl-7 text-sm py-1.5 w-36" />
              </div>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-steel-400 text-xs pointer-events-none">🔍</span>
                <input type="text" placeholder="主旨" value={searchSubject}
                  onChange={e => { setSearchSubject(e.target.value); setPage(1) }}
                  className="input-field pl-7 text-sm py-1.5 w-44" />
              </div>
              <div className="h-6 w-px bg-steel-200" />
              <select value={filterProcess}
                onChange={e => { setFilterProcess(e.target.value as '' | 'processed' | 'unprocessed'); setFilterStatus(''); setPage(1) }}
                className="input-field text-sm py-1.5 w-28">
                <option value="">全部</option>
                <option value="unprocessed">未處理</option>
                <option value="processed">已處理</option>
              </select>
              <select value={filterStatus}
                onChange={e => { setFilterStatus(e.target.value); setFilterProcess(''); setPage(1) }}
                className="input-field text-sm py-1.5 w-28">
                <option value="">全部狀態</option>
                {['收到','已清洗','已建RFQ','已忽略','錯誤'].map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <button onClick={() => { setDateSort(d => d === 'desc' ? 'asc' : 'desc'); setPage(1) }}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  dateSort === 'desc' ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-steel-200 bg-white text-steel-600 hover:bg-steel-50'
                }`}>
                {dateSort === 'desc' ? '↓ 最新' : '↑ 最舊'}
              </button>
              <span className="text-steel-400 text-xs whitespace-nowrap">
                {filtered.length} 筆{hasFilters && <span className="text-amber-500 ml-1">篩選中</span>}
              </span>
              <div className="flex-1" />
              {hasFilters && (
                <button onClick={resetFilters}
                  className="text-xs text-steel-500 hover:text-red-500 border border-steel-200 hover:border-red-200 rounded-lg px-2.5 py-1.5 transition-colors whitespace-nowrap">
                  ✕ 清除
                </button>
              )}
              <button onClick={loadLogs} disabled={logsLoading}
                className="text-xs text-steel-500 hover:text-steel-700 border border-steel-200 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-50 whitespace-nowrap">
                {logsLoading ? '…' : '重新整理'}
              </button>
            </div>

            {logsError && <div className="error-banner">{logsError}</div>}

            {logsLoading ? (
              <div className="flex justify-center py-16"><span className="spinner text-steel-400" /></div>
            ) : filtered.length === 0 ? (
              <div className="card p-12 text-center text-steel-400">
                <p className="text-4xl mb-3">📭</p>
                <p className="font-medium text-steel-600">{hasFilters ? '沒有符合條件的記錄' : '尚無 Email 記錄'}</p>
                {hasFilters && <button onClick={resetFilters} className="mt-3 text-sm text-amber-600 hover:text-amber-800 underline">清除篩選</button>}
              </div>
            ) : (
              <>
                <div className="card overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-steel-50 border-b border-steel-100">
                      <tr>
                        {['寄件人','主旨','日期','狀態','附件','操作'].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-steel-50">
                      {pageLogs.map(log => {
                        const canAct = CAN_ACT_STATUSES.includes(log.status)
                        const isRFQ  = IS_RFQ_STATUSES.includes(log.status)
                        return (
                          <tr key={log.id} className="hover:bg-amber-50 transition-colors">
                            <td className="px-4 py-3 text-steel-600 text-xs max-w-[160px] truncate" title={log.email_from}>{log.email_from}</td>
                            <td className="px-4 py-3 text-steel-800 max-w-[260px]">
                              <div className="truncate" title={log.email_subject}>{log.email_subject || '（無主旨）'}</div>
                              {log.parsed_rfq && (
                                <details className="mt-0.5">
                                  <summary className="text-xs text-steel-400 hover:text-steel-600 cursor-pointer select-none">▶ AI 解析</summary>
                                  <div className="mt-1 bg-steel-50 rounded p-2 text-xs space-y-0.5 text-steel-600">
                                    {Object.entries(log.parsed_rfq).filter(([, v]) => v != null && v !== '').map(([k, v]) => (
                                      <p key={k}><span className="font-medium text-steel-700">{k}：</span>{rfqValueStr(v)}</p>
                                    ))}
                                  </div>
                                </details>
                              )}
                            </td>
                            <td className="px-4 py-3 text-steel-500 text-xs whitespace-nowrap">
                              {log.email_date ? new Date(log.email_date).toLocaleDateString('zh-TW') : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_BADGE[log.status] ?? 'bg-steel-100 text-steel-500'}`}>
                                {log.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {(log.attachments?.length ?? 0) > 0 ? (
                                <button onClick={() => openAttachments(log)} className="text-xs text-amber-600 hover:text-amber-800 font-medium">
                                  📎 {log.attachments!.length}
                                </button>
                              ) : <span className="text-steel-300 text-xs">—</span>}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                {canAct && (
                                  <>
                                    <button onClick={() => openConfirm(log)}
                                      className="text-xs px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-white font-semibold transition-colors whitespace-nowrap">
                                      建立 RFQ
                                    </button>
                                    <button onClick={() => handleIgnore(log.id)}
                                      className="text-xs px-2 py-1 rounded-lg border border-steel-200 text-steel-500 hover:text-steel-700 hover:bg-steel-50 transition-colors whitespace-nowrap">
                                      忽略
                                    </button>
                                  </>
                                )}
                                {isRFQ && log.rfq_id && (
                                  <button onClick={() => router.push('/rfq')}
                                    className="text-xs px-2.5 py-1 rounded-lg border border-green-200 text-green-700 hover:bg-green-50 transition-colors whitespace-nowrap">
                                    查看 RFQ
                                  </button>
                                )}
                                {log.status === '已忽略' && (
                                  <span className="text-xs text-steel-300">—</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-1 pt-2">
                    <button disabled={page === 1} onClick={() => setPage(1)} className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed">«</button>
                    <button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed">‹</button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const start = Math.max(1, Math.min(page - 2, totalPages - 4))
                      const p = start + i
                      return p <= totalPages ? (
                        <button key={p} onClick={() => setPage(p)}
                          className={`px-2 py-1 rounded text-xs ${p === page ? 'bg-amber-400 text-white font-semibold' : 'bg-steel-100 text-steel-600 hover:bg-steel-200'}`}>{p}</button>
                      ) : null
                    })}
                    <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)} className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed">›</button>
                    <button disabled={page === totalPages} onClick={() => setPage(totalPages)} className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed">»</button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* 附件 Modal */}
      {attLog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4" onClick={() => setAttLog(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-steel-900">附件清單</h2>
              <button onClick={() => setAttLog(null)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>
            <p className="text-steel-500 text-xs mb-4 truncate">{attLog.email_subject || '（無主旨）'}</p>
            {attLoad ? (
              <div className="flex justify-center py-8"><span className="spinner text-steel-400" /></div>
            ) : attList.length === 0 ? (
              <p className="text-steel-400 text-sm text-center py-4">無附件</p>
            ) : (
              <div className="space-y-2">
                {attList.map((att, i) => (
                  <div key={i} className="flex items-center justify-between bg-steel-50 rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-steel-400">📎</span>
                      <div className="min-w-0">
                        <p className="text-steel-800 text-sm font-medium truncate">{att.filename}</p>
                        <p className="text-steel-400 text-xs">{att.type}</p>
                      </div>
                    </div>
                    {att.url && (
                      <a href={att.url} target="_blank" rel="noopener noreferrer"
                        className="ml-2 shrink-0 text-xs text-amber-600 hover:text-amber-800 font-medium">下載</a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 建立 RFQ Modal */}
      {confirmLog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4" onClick={() => !confirming && setConfirmLog(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-bold text-steel-900">建立 RFQ 並進行 AI 估價</h2>
              <button onClick={() => setConfirmLog(null)} disabled={confirming} className="text-steel-400 hover:text-steel-600 text-xl disabled:opacity-30">✕</button>
            </div>
            <p className="text-steel-500 text-xs mb-1 truncate">{confirmLog.email_subject || '（無主旨）'}</p>
            {(confirmLog.attachments?.length ?? 0) > 0 && (
              <p className="text-green-600 text-xs mb-4">✅ 已有 {confirmLog.attachments!.length} 個附件，AI 估價時將自動帶入</p>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-steel-600 mb-1">產品名稱</label>
                <input className="input-field w-full text-sm py-1.5" value={confirmFields.product_name ?? ''}
                  onChange={e => setConfirmFields(f => ({ ...f, product_name: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-steel-600 mb-1">材質（參考）</label>
                  <input className="input-field w-full text-sm py-1.5" value={confirmFields.material ?? ''}
                    onChange={e => setConfirmFields(f => ({ ...f, material: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-steel-600 mb-1">數量</label>
                  <input type="number" className="input-field w-full text-sm py-1.5" value={confirmFields.quantity ?? ''}
                    onChange={e => setConfirmFields(f => ({ ...f, quantity: Number(e.target.value) || undefined }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-steel-600 mb-1">加工製程（參考）</label>
                <input className="input-field w-full text-sm py-1.5" value={confirmFields.processes ?? ''}
                  onChange={e => setConfirmFields(f => ({ ...f, processes: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-steel-600 mb-1">備註</label>
                <textarea className="input-field w-full text-sm py-1.5 resize-none" rows={2} value={confirmFields.notes ?? ''}
                  onChange={e => setConfirmFields(f => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>
            {confirmMsg && (
              <p className={`mt-3 text-sm ${confirmMsg.startsWith('✅') ? 'text-green-600' : 'text-red-600'}`}>{confirmMsg}</p>
            )}
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setConfirmLog(null)} disabled={confirming}
                className="px-4 py-2 text-sm border border-steel-200 rounded-lg text-steel-600 hover:bg-steel-50 transition-colors disabled:opacity-30">
                取消
              </button>
              <button onClick={handleConfirm} disabled={confirming}
                className="px-4 py-2 text-sm bg-amber-400 hover:bg-amber-500 text-white font-semibold rounded-lg transition-colors disabled:opacity-50">
                {confirming ? '建立中…' : '確認 → 前往 AI 估價'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
