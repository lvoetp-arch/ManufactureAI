'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import TopNav from '@/components/TopNav'
import { quotesAPI, TokenStorage } from '@/lib/api'
import type { QuoteRecord } from '@/types'

export default function QuoteRecordPage() {
  const params  = useParams()
  const router  = useRouter()
  const quoteId = params.id as string
  const user    = TokenStorage.getUser()

  const [quote, setQuote]         = useState<QuoteRecord | null>(null)
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')
  const [saving, setSaving]       = useState(false)
  const [saveMsg, setSaveMsg]     = useState('')

  // 可編輯欄位
  const [unitPrice, setUnitPrice]   = useState('')
  const [totalPrice, setTotalPrice] = useState('')
  const [notes, setNotes]           = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await quotesAPI.get(quoteId)
      setQuote(data)
      setUnitPrice(String(data.final_unit_price ?? data.unit_price ?? ''))
      setTotalPrice(String(data.final_total_price ?? data.total_price ?? ''))
      setNotes(data.notes ?? '')
    } catch {
      setError('載入報價單失敗')
    } finally {
      setLoading(false)
    }
  }, [quoteId])

  useEffect(() => { load() }, [load])

  async function handleSave() {
    if (!quote) return
    setSaving(true)
    setSaveMsg('')
    try {
      await quotesAPI.update(quoteId, {
        final_unit_price:  parseFloat(unitPrice)  || undefined,
        final_total_price: parseFloat(totalPrice) || undefined,
        notes: notes || undefined,
      })
      setSaveMsg('已儲存')
      await load()
      setTimeout(() => setSaveMsg(''), 3000)
    } catch {
      setSaveMsg('儲存失敗')
    } finally {
      setSaving(false)
    }
  }

  // 解析 ai_output
  let aiOutput: Record<string, string> = {}
  if (quote?.ai_output) {
    try { aiOutput = JSON.parse(quote.ai_output) } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen bg-steel-950">
      <TopNav user={user} />

      <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => router.back()}
            className="text-steel-400 hover:text-white text-sm transition-colors"
          >
            ← 返回
          </button>
          <h1 className="text-2xl font-bold text-white">報價單詳情</h1>
          {quote && (
            <span className={`ml-2 px-2 py-0.5 rounded text-xs font-medium ${
              quote.locked
                ? 'bg-red-900 text-red-300'
                : 'bg-emerald-900 text-emerald-300'
            }`}>
              {quote.locked ? '🔒 鎖定中' : '🔓 已解鎖'}
            </span>
          )}
        </div>

        {error && (
          <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-xl px-4 py-3 mb-6 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="text-center text-steel-400 py-16">載入中...</div>
        ) : !quote ? null : (
          <div className="space-y-5">

            {/* 鎖定提示 */}
            {quote.locked && (
              <div className="bg-amber-900/20 border border-amber-800 rounded-xl px-4 py-4">
                <div className="flex items-start gap-3">
                  <span className="text-amber-400 text-xl">⏳</span>
                  <div>
                    <p className="text-amber-300 font-medium text-sm">報價單尚未解鎖</p>
                    <p className="text-amber-400/70 text-xs mt-1">
                      等待詢價單工廠簽回後自動解鎖。請前往
                      <button
                        onClick={() => router.push('/inquiry')}
                        className="text-amber-300 underline mx-1"
                      >
                        詢價單管理
                      </button>
                      操作工廠簽回。
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 基本資訊 */}
            <div className="bg-steel-900 border border-steel-800 rounded-2xl p-5">
              <h2 className="text-white font-semibold mb-4">報價資訊</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-steel-500 text-xs mb-1">報價單 ID</p>
                  <p className="text-steel-300 font-mono">{quote.id.slice(0, 8).toUpperCase()}</p>
                </div>
                <div>
                  <p className="text-steel-500 text-xs mb-1">AI 估算單價</p>
                  <p className="text-white font-semibold">
                    {quote.unit_price ? `NT$${Number(quote.unit_price).toLocaleString()}` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-steel-500 text-xs mb-1">AI 估算總價</p>
                  <p className="text-white font-semibold">
                    {quote.total_price ? `NT$${Number(quote.total_price).toLocaleString()}` : '—'}
                  </p>
                </div>
                {quote.final_unit_price != null && (
                  <div>
                    <p className="text-steel-500 text-xs mb-1">最終單價</p>
                    <p className="text-emerald-400 font-bold">NT${Number(quote.final_unit_price).toLocaleString()}</p>
                  </div>
                )}
                {quote.final_total_price != null && (
                  <div>
                    <p className="text-steel-500 text-xs mb-1">最終總價</p>
                    <p className="text-emerald-400 font-bold">NT${Number(quote.final_total_price).toLocaleString()}</p>
                  </div>
                )}
                <div>
                  <p className="text-steel-500 text-xs mb-1">建立時間</p>
                  <p className="text-steel-300">{new Date(quote.created_at).toLocaleDateString('zh-TW')}</p>
                </div>
              </div>
            </div>

            {/* AI 分析 */}
            {aiOutput.quote_range && (
              <div className="bg-steel-900 border border-steel-800 rounded-2xl p-5">
                <h2 className="text-white font-semibold mb-4">AI 報價分析</h2>
                <div className="space-y-4 text-sm">
                  {[
                    { key: 'quote_range',      label: '報價建議範圍' },
                    { key: 'process_risk',     label: '製程風險提醒' },
                    { key: 'suggestions',      label: '建議注意事項' },
                    { key: 'drawing_analysis', label: '圖紙/3D 分析' },
                  ].map(({ key, label }) =>
                    aiOutput[key] ? (
                      <div key={key}>
                        <p className="text-steel-500 text-xs font-medium mb-1.5">{label}</p>
                        <pre className="text-steel-300 text-xs whitespace-pre-wrap leading-relaxed bg-steel-800 rounded-xl p-3">
                          {aiOutput[key]}
                        </pre>
                      </div>
                    ) : null
                  )}
                </div>
              </div>
            )}

            {/* 人工編修 */}
            <div className={`bg-steel-900 border rounded-2xl p-5 ${quote.locked ? 'border-steel-800 opacity-50 pointer-events-none' : 'border-steel-700'}`}>
              <h2 className="text-white font-semibold mb-4">
                人工調整最終報價
                {quote.locked && <span className="ml-2 text-steel-500 text-xs font-normal">（解鎖後可編輯）</span>}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-steel-400 text-xs mb-1.5">最終單價（NT$）</label>
                  <input
                    type="number"
                    value={unitPrice}
                    onChange={e => setUnitPrice(e.target.value)}
                    disabled={quote.locked}
                    className="w-full bg-steel-800 border border-steel-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-steel-400 text-xs mb-1.5">最終總價（NT$）</label>
                  <input
                    type="number"
                    value={totalPrice}
                    onChange={e => setTotalPrice(e.target.value)}
                    disabled={quote.locked}
                    className="w-full bg-steel-800 border border-steel-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-steel-400 text-xs mb-1.5">報價備註</label>
                  <textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    disabled={quote.locked}
                    rows={3}
                    placeholder="交期、付款條件、特殊條款..."
                    className="w-full bg-steel-800 border border-steel-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-amber-500 resize-none disabled:opacity-50"
                  />
                </div>
              </div>

              {!quote.locked && (
                <div className="flex items-center gap-4 mt-4">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {saving ? '儲存中...' : '儲存報價'}
                  </button>
                  {saveMsg && (
                    <span className={`text-sm ${saveMsg === '已儲存' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {saveMsg}
                    </span>
                  )}
                </div>
              )}
            </div>

          </div>
        )}
      </main>
    </div>
  )
}
