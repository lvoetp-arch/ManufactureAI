'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { emailAPI, TokenStorage } from '@/lib/api'
import AppShell from '@/components/AppShell'
import type { AuthResponse, EmailSettings, EmailLog, EmailAttachment } from '@/types'

// ── 狀態徽章 ─────────────────────────────────────────────────────────────────
const STATUS_BADGE: Record<string, string> = {
  '收到':   'bg-blue-100 text-blue-700',
  '已清洗': 'bg-amber-100 text-amber-700',
  '已確認': 'bg-green-100 text-green-700',
  '已忽略': 'bg-steel-100 text-steel-500',
  '錯誤':   'bg-red-100 text-red-700',
}

// ── 主元件 ──────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const router = useRouter()

  // ── 基本狀態 ──────────────────────────────────────────────────────────────
  const [user,    setUser]    = useState<AuthResponse['user'] | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab,     setTab]     = useState<'email' | 'logs'>('email')

  // ── Email 設定 ─────────────────────────────────────────────────────────────
  const [settings,    setSettings]    = useState<EmailSettings | null>(null)
  const [settingsMsg, setSettingsMsg] = useState('')
  const [syncing,     setSyncing]     = useState(false)
  const [syncMsg,     setSyncMsg]     = useState('')

  // ── Gmail OAuth ────────────────────────────────────────────────────────────
  const [oauthStatus, setOauthStatus] = useState<{
    connected: boolean; email?: string; error?: string
  }>({ connected: false })

  // ── Email 記錄 ─────────────────────────────────────────────────────────────
  const [logs,        setLogs]        = useState<EmailLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logsError,   setLogsError]   = useState('')

  // ── 附件 modal ─────────────────────────────────────────────────────────────
  const [attLog,   setAttLog]   = useState<EmailLog | null>(null)
  const [attList,  setAttList]  = useState<EmailAttachment[]>([])
  const [attLoad,  setAttLoad]  = useState(false)

  // ── 分頁 ───────────────────────────────────────────────────────────────────
  const [page,      setPage]      = useState(1)
  const [filterStatus, setFilter] = useState('')
  const PER_PAGE = 20

  // ── 初始化 ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const u = TokenStorage.getUser()
    if (!u) { router.push('/login'); return }
    setUser(u)

    Promise.all([
      emailAPI.getSettings().catch(() => null),
      emailAPI.getOAuthStatus().catch(() => ({ connected: false })),
    ]).then(([s, o]) => {
      if (s) setSettings(s)
      setOauthStatus(o)
    }).finally(() => setLoading(false))
  }, [])

  // ── 載入 Email 記錄 ────────────────────────────────────────────────────────
  async function loadLogs() {
    setLogsLoading(true)
    setLogsError('')
    try {
      const data = await emailAPI.getLogs()
      setLogs(data)
    } catch {
      setLogsError('無法載入 Email 記錄')
    } finally {
      setLogsLoading(false)
    }
  }

  useEffect(() => {
    if (tab === 'logs' && logs.length === 0) loadLogs()
  }, [tab])

  // ── 儲存設定 ───────────────────────────────────────────────────────────────
  async function handleSaveSettings() {
    if (!settings) return
    try {
      await emailAPI.saveSettings(settings)
      setSettingsMsg('✅ 設定已儲存')
      setTimeout(() => setSettingsMsg(''), 3000)
    } catch {
      setSettingsMsg('❌ 儲存失敗')
    }
  }

  // ── Gmail OAuth ────────────────────────────────────────────────────────────
  async function handleGmailConnect() {
    try {
      const { auth_url } = await emailAPI.getAuthUrl()
      window.location.href = auth_url
    } catch {
      alert('無法取得 OAuth URL，請稍後再試')
    }
  }

  async function handleGmailDisconnect() {
    if (!confirm('確定要解除 Gmail 連線？')) return
    try {
      await emailAPI.disconnect()
      setOauthStatus({ connected: false })
    } catch {
      alert('解除連線失敗')
    }
  }

  // ── 手動同步 ───────────────────────────────────────────────────────────────
  async function handleSync() {
    setSyncing(true)
    setSyncMsg('')
    try {
      const result = await emailAPI.syncEmails()
      setSyncMsg(result.message)
      await loadLogs()
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setSyncMsg(`❌ ${err?.detail || '同步失敗'}`)
    } finally {
      setSyncing(false)
    }
  }

  // ── 開啟附件 ───────────────────────────────────────────────────────────────
  async function openAttachments(log: EmailLog) {
    setAttLog(log)
    setAttList([])
    setAttLoad(true)
    try {
      const list = await emailAPI.getAttachments(log.id)
      setAttList(list)
    } catch {
      setAttList([])
    } finally {
      setAttLoad(false)
    }
  }

  // ── 分頁 & 篩選 ────────────────────────────────────────────────────────────
  const filtered = useMemo(() =>
    filterStatus ? logs.filter(l => l.status === filterStatus) : logs,
    [logs, filterStatus]
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const pageLogs   = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  // ── render ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <AppShell>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
          <span className="spinner" style={{ color: 'var(--text-sub)' }} />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <main className="max-w-3xl mx-auto px-4 py-8">

        {/* ── 頁首 ── */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-main)' }}>帳號設定</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-sub)' }}>
            {user?.full_name}・{user?.email}
          </p>
        </div>

        {/* ── Tab ── */}
        <div className="flex border-b border-steel-200 mb-6">
          {([
            { key: 'email', label: '📧 Email 收件設定' },
            { key: 'logs',  label: '📋 Email 記錄' },
          ] as const).map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setPage(1) }}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.key
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-steel-500 hover:text-steel-800'
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ══════════ Tab: Email 設定 ══════════ */}
        {tab === 'email' && (
          <div className="space-y-6">

            {/* Gmail OAuth 狀態 */}
            <div className="card p-5">
              <h2 className="font-semibold text-steel-800 mb-3">Gmail 連線狀態</h2>
              {oauthStatus.connected ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-lg px-4 py-3 text-sm">
                    <span className="text-base">✅</span>
                    <span>已連線：<strong>{oauthStatus.email}</strong></span>
                  </div>
                  <button onClick={handleGmailDisconnect}
                    className="px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors">
                    解除 Gmail 連線
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-steel-500 text-sm">尚未連接 Gmail，連接後系統可自動讀取詢價信件。</p>
                  {oauthStatus.error && (
                    <p className="text-red-500 text-xs">{oauthStatus.error}</p>
                  )}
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

            {/* 手動同步 */}
            {oauthStatus.connected && (
              <div className="card p-5">
                <h2 className="font-semibold text-steel-800 mb-1">手動同步</h2>
                <p className="text-steel-500 text-xs mb-3">立即從 Gmail 拉取最新的詢價信件</p>
                <div className="flex items-center gap-3">
                  <button onClick={handleSync} disabled={syncing}
                    className="btn-accent px-4 py-2 text-sm disabled:opacity-50">
                    {syncing ? '同步中…' : '立即同步'}
                  </button>
                  {syncMsg && (
                    <span className="text-sm text-steel-600">{syncMsg}</span>
                  )}
                </div>
              </div>
            )}

            {/* Email 關鍵字設定 */}
            {settings && (
              <div className="card p-5">
                <h2 className="font-semibold text-steel-800 mb-4">收件篩選關鍵字</h2>
                <div className="space-y-3">
                  {[
                    { key: 'subject_keywords' as const, label: '主旨關鍵字', placeholder: '詢價, RFQ, 報價' },
                    { key: 'sender_whitelist' as const, label: '寄件人白名單', placeholder: '@company.com, buyer@gmail.com' },
                    { key: 'sender_blacklist' as const, label: '寄件人黑名單', placeholder: 'noreply@, spam@' },
                  ].map(({ key, label, placeholder }) => (
                    <div key={key}>
                      <label className="block text-xs font-semibold text-steel-600 mb-1">{label}</label>
                      <input
                        type="text"
                        value={(settings[key] ?? []).join(', ')}
                        onChange={e => setSettings(s => s ? {
                          ...s,
                          [key]: e.target.value.split(',').map(v => v.trim()).filter(Boolean),
                        } : s)}
                        placeholder={placeholder}
                        className="input-field w-full text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3 mt-4">
                  <button onClick={handleSaveSettings} className="btn-primary px-4 py-2 text-sm">
                    儲存設定
                  </button>
                  {settingsMsg && <span className="text-sm text-steel-600">{settingsMsg}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════ Tab: Email 記錄 ══════════ */}
        {tab === 'logs' && (
          <div className="space-y-4">

            {/* 工具列 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <select
                  value={filterStatus}
                  onChange={e => { setFilter(e.target.value); setPage(1) }}
                  className="input-field text-sm py-1.5 pr-6"
                >
                  <option value="">全部狀態</option>
                  {['收到', '已清洗', '已確認', '已忽略', '錯誤'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <span className="text-steel-400 text-xs">{filtered.length} 筆</span>
              </div>
              <button onClick={loadLogs} disabled={logsLoading}
                className="text-xs text-steel-500 hover:text-steel-700 border border-steel-200 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50">
                {logsLoading ? '載入中…' : '重新整理'}
              </button>
            </div>

            {logsError && <div className="error-banner">{logsError}</div>}

            {logsLoading ? (
              <div className="flex justify-center py-16">
                <span className="spinner text-steel-400" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-12 text-center text-steel-400">
                <p className="text-4xl mb-3">📭</p>
                <p className="font-medium text-steel-600">
                  {filterStatus ? `沒有「${filterStatus}」的記錄` : '尚無 Email 記錄'}
                </p>
              </div>
            ) : (
              <>
                <div className="card overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-steel-50 border-b border-steel-100">
                      <tr>
                        {['寄件人', '主旨', '日期', '狀態', '附件', ''].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-steel-50">
                      {pageLogs.map(log => (
                        <tr key={log.id} className="hover:bg-amber-50 transition-colors">
                          <td className="px-4 py-3 text-steel-600 text-xs max-w-[120px] truncate">{log.email_from}</td>
                          <td className="px-4 py-3 text-steel-800 max-w-[180px] truncate">{log.email_subject || '（無主旨）'}</td>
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
                              <button
                                onClick={() => openAttachments(log)}
                                className="text-xs text-amber-600 hover:text-amber-800 font-medium"
                              >
                                📎 {log.attachments!.length}
                              </button>
                            ) : (
                              <span className="text-steel-300 text-xs">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {log.parsed_rfq && (
                              <details className="text-xs text-steel-500 cursor-pointer">
                                <summary className="hover:text-steel-700">AI 解析</summary>
                                <div className="mt-1 bg-steel-50 rounded-lg p-2 text-left space-y-0.5">
                                  {Object.entries(log.parsed_rfq).filter(([, v]) => v).map(([k, v]) => (
                                    <p key={k}><span className="font-medium">{k}：</span>{String(v)}</p>
                                  ))}
                                </div>
                              </details>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 分頁 */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-1 pt-2">
                    <button disabled={page === 1} onClick={() => setPage(1)}
                      className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      «
                    </button>
                    <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                      className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      ‹
                    </button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const start = Math.max(1, Math.min(page - 2, totalPages - 4))
                      const p = start + i
                      return p <= totalPages ? (
                        <button key={p} onClick={() => setPage(p)}
                          className={`px-2 py-1 rounded text-xs transition-colors ${
                            p === page
                              ? 'bg-amber-400 text-white font-semibold'
                              : 'bg-steel-100 text-steel-600 hover:bg-steel-200'
                          }`}>
                          {p}
                        </button>
                      ) : null
                    })}
                    <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)}
                      className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      ›
                    </button>
                    <button disabled={page === totalPages} onClick={() => setPage(totalPages)}
                      className="px-2 py-1 rounded text-xs bg-steel-100 text-steel-600 hover:bg-steel-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      »
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* ── 附件 Modal ── */}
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
                {attList.map(att => (
                  <div key={att.id} className="flex items-center justify-between bg-steel-50 rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-steel-400 text-base">📎</span>
                      <div className="min-w-0">
                        <p className="text-steel-800 text-sm font-medium truncate">{att.filename}</p>
                        <p className="text-steel-400 text-xs">{att.mime_type}</p>
                      </div>
                    </div>
                    {att.download_url && (
                      <a
                        href={att.download_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 shrink-0 text-xs text-amber-600 hover:text-amber-800 font-medium"
                      >
                        下載
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  )
}
