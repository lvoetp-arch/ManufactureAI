'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/useAuth'
import { rfqAPI, quoteAPI, stripeAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import UpgradeModal from '@/components/UpgradeModal'
import type { RFQItem, StripeStatus } from '@/types'

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  pending:  { label: '待報價', color: 'bg-yellow-100 text-yellow-800' },
  quoted:   { label: '已報價', color: 'bg-blue-100 text-blue-800' },
  accepted: { label: '已接受', color: 'bg-green-100 text-green-800' },
  rejected: { label: '已拒絕', color: 'bg-red-100 text-red-800' },
  '已報價': { label: '已報價', color: 'bg-blue-100 text-blue-800' },
  '待處理': { label: '待報價', color: 'bg-yellow-100 text-yellow-800' },
  '已接受': { label: '已接受', color: 'bg-green-100 text-green-800' },
  '已拒絕': { label: '已拒絕', color: 'bg-red-100 text-red-800' },
}

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const [rfqs, setRfqs] = useState<RFQItem[]>([])
  const [rfqLoading, setRfqLoading] = useState(true)
  const [rfqError, setRfqError] = useState('')
  const [selected, setSelected] = useState<RFQItem | null>(null)
  const [quoteDetail, setQuoteDetail] = useState<{ id?: string; ai_output: string; unit_price: number; total_price: number } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)

  // ★ 訂閱狀態
  const [planStatus, setPlanStatus] = useState<StripeStatus | null>(null)
  const [showUpgrade, setShowUpgrade] = useState(false)

  async function openModal(rfq: RFQItem) {
    setSelected(rfq)
    setQuoteDetail(null)
    setDetailLoading(true)
    try {
      const q = await rfqAPI.getQuote(rfq.id)
      setQuoteDetail(q)
    } catch {
      setQuoteDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  function closeModal() {
    setSelected(null)
    setQuoteDetail(null)
  }

  const thisMonthCount = rfqs.filter((r) => {
    const d = new Date(r.created_at)
    const now = new Date()
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  }).length

  const recentRfqs = rfqs.slice(0, 5)

  useEffect(() => {
    if (!user) return
    rfqAPI
      .list()
      .then(setRfqs)
      .catch(() => setRfqError('無法載入 RFQ 清單'))
      .finally(() => setRfqLoading(false))

    // ★ 載入 plan 狀態
    stripeAPI.getStatus()
      .then(setPlanStatus)
      .catch(() => {/* 靜默失敗 */})
  }, [user])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    )
  }

  const getName = (rfq: RFQItem) => rfq.product_name || rfq.part_name || '—'
  const getProcess = (rfq: RFQItem) => rfq.processes || rfq.process || '—'

  return (
    <div className="min-h-screen bg-steel-50">
      <TopNav user={user} />

      {/* ★ 升級 Modal */}
      {showUpgrade && planStatus && (
        <UpgradeModal
          used={planStatus.used}
          limit={planStatus.limit ?? 5}
          onClose={() => setShowUpgrade(false)}
        />
      )}

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Welcome */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-steel-900">
            歡迎回來，{user?.full_name} 👋
          </h1>
          {user?.company_name && (
            <p className="text-steel-500 mt-1 text-sm">{user.company_name}</p>
          )}
        </div>

        {/* Quick action cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          <Link href="/quote" className="card p-6 hover:shadow-md transition-shadow group">
            <div className="text-3xl mb-3">🤖</div>
            <h3 className="font-semibold text-steel-900 group-hover:text-amber-600 transition-colors">
              AI 快速報價
            </h3>
            <p className="text-steel-500 text-sm mt-1">
              輸入零件規格，Gemini AI 秒速生成報價
            </p>
          </Link>

          <div className="card p-6">
            <div className="text-3xl mb-3">📋</div>
            <h3 className="font-semibold text-steel-900">詢價單管理</h3>
            <p className="text-steel-500 text-sm mt-1">
              本月 <span className="text-steel-900 font-bold">{thisMonthCount}</span> 筆，共{' '}
              <span className="text-steel-900 font-bold">{rfqs.length}</span> 筆詢價記錄
            </p>
          </div>

          {/* ★ 使用量 / Plan 卡片 */}
          <div className="card p-6">
            <div className="text-3xl mb-3">{planStatus?.is_pro ? '⭐' : '📊'}</div>
            <h3 className="font-semibold text-steel-900">
              {planStatus?.is_pro ? 'Pro 方案' : '免費版'}
            </h3>
            {planStatus ? (
              planStatus.is_pro ? (
                <p className="text-steel-500 text-sm mt-1">AI 報價無限次數</p>
              ) : (
                <>
                  <p className="text-steel-500 text-sm mt-1">
                    本月已用{' '}
                    <span className={`font-bold ${planStatus.used >= (planStatus.limit ?? 5) ? 'text-red-600' : 'text-steel-900'}`}>
                      {planStatus.used}
                    </span>
                    {' '}/{' '}
                    <span className="text-steel-900 font-bold">{planStatus.limit}</span>{' '}
                    次
                  </p>
                  {/* 進度條 */}
                  <div className="mt-2 h-1.5 bg-steel-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        planStatus.used >= (planStatus.limit ?? 5)
                          ? 'bg-red-500'
                          : planStatus.used >= (planStatus.limit ?? 5) * 0.8
                          ? 'bg-amber-400'
                          : 'bg-green-400'
                      }`}
                      style={{ width: `${Math.min(100, (planStatus.used / (planStatus.limit ?? 5)) * 100)}%` }}
                    />
                  </div>
                  {planStatus.used >= (planStatus.limit ?? 5) ? (
                    <button
                      onClick={() => setShowUpgrade(true)}
                      className="mt-2 text-xs text-amber-600 font-semibold hover:underline"
                    >
                      升級 Pro →
                    </button>
                  ) : (
                    <p className="text-xs text-steel-400 mt-1">剩餘 {planStatus.remaining} 次</p>
                  )}
                </>
              )
            ) : (
              <p className="text-steel-500 text-sm mt-1">
                已接受{' '}
                <span className="text-green-600 font-bold">
                  {rfqs.filter((r) => r.status === 'accepted' || r.status === '已接受').length}
                </span>{' '}
                筆
              </p>
            )}
          </div>
        </div>

        {/* ★ 使用量接近上限提示橫幅 */}
        {planStatus && !planStatus.is_pro && planStatus.used >= (planStatus.limit ?? 5) * 0.8 && planStatus.used < (planStatus.limit ?? 5) && (
          <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 flex items-center justify-between">
            <p className="text-sm text-amber-800">
              ⚠️ 本月 AI 報價剩餘 <strong>{planStatus.remaining}</strong> 次，升級 Pro 享無限次數
            </p>
            <button
              onClick={() => setShowUpgrade(true)}
              className="text-xs font-semibold text-amber-700 border border-amber-300 rounded-lg px-3 py-1.5 hover:bg-amber-100 transition-colors"
            >
              升級 →
            </button>
          </div>
        )}

        {/* RFQ Table */}
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-steel-100 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-steel-900">最近詢價單</h2>
              <p className="text-xs text-steel-400 mt-0.5">顯示最近 5 筆，點擊列查看詳情</p>
            </div>
            <Link href="/quote" className="btn-accent text-xs px-3 py-1.5">
              + 新增報價
            </Link>
          </div>

          {rfqLoading ? (
            <div className="flex items-center justify-center py-12">
              <span className="spinner text-steel-400" />
            </div>
          ) : rfqError ? (
            <div className="error-banner m-4">{rfqError}</div>
          ) : recentRfqs.length === 0 ? (
            <div className="text-center py-16 text-steel-400">
              <p className="text-4xl mb-3">📭</p>
              <p className="font-medium">還沒有詢價記錄</p>
              <p className="text-sm mt-1">
                前往{' '}
                <Link href="/quote" className="text-amber-600 underline">
                  AI 報價
                </Link>{' '}
                建立第一筆
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-steel-50 border-b border-steel-100">
                  <tr>
                    {['零件名稱', '材料', '加工', '數量', '單件', '狀態', '建立日期'].map((h) => (
                      <th
                        key={h}
                        className="text-left px-6 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-steel-50">
                  {recentRfqs.map((rfq) => {
                    const statusCfg = STATUS_LABEL[rfq.status] ?? { label: rfq.status, color: 'bg-steel-100 text-steel-600' }
                    return (
                      <tr
                        key={rfq.id}
                        className="hover:bg-amber-50 transition-colors cursor-pointer"
                        onClick={() => openModal(rfq)}
                      >
                        <td className="px-6 py-4 font-medium text-steel-900">
                          {getName(rfq)}
                        </td>
                        <td className="px-6 py-4 text-steel-600">{rfq.material || '—'}</td>
                        <td className="px-6 py-4 text-steel-600">{getProcess(rfq)}</td>
                        <td className="px-6 py-4 text-steel-600">
                          {rfq.quantity != null ? rfq.quantity.toLocaleString() : '—'}
                        </td>
                        <td className="px-6 py-4 text-steel-600">
                          {rfq.unit_price ? `NT$ ${rfq.unit_price.toLocaleString()}` : '—'}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${statusCfg.color}`}>
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-steel-500">
                          {new Date(rfq.created_at).toLocaleDateString('zh-TW')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* ── 詳細 Modal ── */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 px-4 py-8 overflow-y-auto"
          onClick={closeModal}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-steel-900 text-lg">{getName(selected)}</h2>
              <button onClick={closeModal} className="text-steel-400 hover:text-steel-600 text-xl leading-none">✕</button>
            </div>

            {/* 基本資訊 */}
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-steel-50 rounded-lg p-3">
                  <p className="text-xs text-steel-400">材質</p>
                  <p className="font-medium text-steel-800 mt-0.5">{selected.material || '—'}</p>
                </div>
                <div className="bg-steel-50 rounded-lg p-3">
                  <p className="text-xs text-steel-400">數量</p>
                  <p className="font-medium text-steel-800 mt-0.5">
                    {selected.quantity != null ? selected.quantity.toLocaleString() : '—'} 件
                  </p>
                </div>
              </div>

              {getProcess(selected) !== '—' && (
                <div className="bg-steel-50 rounded-lg p-3">
                  <p className="text-xs text-steel-400">加工製程</p>
                  <p className="font-medium text-steel-800 mt-0.5">{getProcess(selected)}</p>
                </div>
              )}

              {/* 報價數字 */}
              {(selected.unit_price || selected.total_price) && (
                <div className="grid grid-cols-2 gap-3">
                  {selected.unit_price && (
                    <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
                      <p className="text-xs text-steel-400">單件成本</p>
                      <p className="font-bold text-amber-700 mt-0.5 text-lg">NT$ {selected.unit_price.toLocaleString()}</p>
                    </div>
                  )}
                  {selected.total_price && (
                    <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
                      <p className="text-xs text-steel-400">總生產成本</p>
                      <p className="font-bold text-amber-700 mt-0.5 text-lg">NT$ {selected.total_price.toLocaleString()}</p>
                    </div>
                  )}
                </div>
              )}

              {/* AI 分析內容 */}
              {detailLoading && (
                <div className="flex items-center justify-center py-6">
                  <span className="spinner text-steel-400" />
                  <span className="ml-2 text-sm text-steel-400">載入 AI 分析中…</span>
                </div>
              )}

              {quoteDetail && (() => {
                let ai: Record<string, string> = {}
                try { ai = JSON.parse(quoteDetail.ai_output) } catch { ai = { quote_range: quoteDetail.ai_output } }
                const renderMd = (text: string) => ({
                  __html: text.trim()
                    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                    .replace(/^\* /gm, '')
                    .replace(/\n/g, '<br/>')
                })
                return (
                  <div className="space-y-3 border-t border-steel-100 pt-3">
                    {ai.quote_range && (
                      <div className="bg-steel-50 rounded-lg p-3">
                        <p className="text-xs font-semibold text-steel-600 mb-2">📊 報價建議範圍</p>
                        <div className="text-xs text-steel-700 leading-relaxed" dangerouslySetInnerHTML={renderMd(ai.quote_range)} />
                      </div>
                    )}
                    {ai.process_risk && (
                      <div className="bg-red-50 rounded-lg p-3">
                        <p className="text-xs font-semibold text-red-700 mb-2">⚠️ 製程風險</p>
                        <div className="text-xs text-steel-700 leading-relaxed" dangerouslySetInnerHTML={renderMd(ai.process_risk)} />
                      </div>
                    )}
                    {ai.suggestions && (
                      <div className="bg-blue-50 rounded-lg p-3">
                        <p className="text-xs font-semibold text-blue-700 mb-2">💡 建議注意事項</p>
                        <div className="text-xs text-steel-700 leading-relaxed" dangerouslySetInnerHTML={renderMd(ai.suggestions)} />
                      </div>
                    )}
                    {ai.drawing_analysis && (
                      <div className="bg-steel-800 rounded-lg p-3">
                        <p className="text-xs font-semibold text-amber-400 mb-2">🗂️ 圖紙 / 3D 檔分析</p>
                        <div className="text-xs text-steel-300 leading-relaxed" dangerouslySetInnerHTML={renderMd(ai.drawing_analysis)} />
                      </div>
                    )}
                  </div>
                )
              })()}

              <div className="flex items-center justify-between pt-2 border-t border-steel-100">
                <div>
                  <p className="text-xs text-steel-400">狀態</p>
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold mt-1 ${(STATUS_LABEL[selected.status] ?? { color: 'bg-steel-100 text-steel-600' }).color}`}>
                    {(STATUS_LABEL[selected.status] ?? { label: selected.status }).label}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-xs text-steel-400">建立日期</p>
                  <p className="text-steel-600 mt-0.5">{new Date(selected.created_at).toLocaleDateString('zh-TW')}</p>
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              {quoteDetail?.id && (
                <button
                  onClick={async () => {
                    setPdfLoading(true)
                    try { await quoteAPI.downloadPDF(quoteDetail.id!) }
                    catch { alert('PDF 下載失敗') }
                    finally { setPdfLoading(false) }
                  }}
                  disabled={pdfLoading}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-700 text-sm hover:bg-steel-50 transition-colors font-medium disabled:opacity-50"
                >
                  {pdfLoading ? '產生中…' : '↓ 下載報價單 PDF'}
                </button>
              )}
              <Link href="/quote" className="flex-1 btn-accent text-center py-2.5 text-sm block" onClick={closeModal}>
                重新報價
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
