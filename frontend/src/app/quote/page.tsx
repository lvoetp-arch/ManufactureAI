'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useAuth } from '@/lib/useAuth'
import { quoteAPI, optionsAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { QuoteResponse, OptionsResponse, APIError } from '@/types'

// Fallback options if the API call fails
const FALLBACK_OPTIONS: OptionsResponse = {
  materials: [
    { id: 'aluminum_6061', name: '鋁合金 6061' },
    { id: 'stainless_304', name: '不鏽鋼 304' },
    { id: 'carbon_steel', name: '碳鋼' },
    { id: 'titanium_gr5', name: '鈦合金 Grade 5' },
    { id: 'abs_plastic',  name: 'ABS 塑料' },
    { id: 'pom',          name: 'POM 賽鋼' },
  ],
  processes: [
    { id: 'cnc_milling',  name: 'CNC 銑削' },
    { id: 'cnc_turning',  name: 'CNC 車削' },
    { id: 'wire_edm',     name: '線切割 EDM' },
    { id: '3d_printing',  name: '3D 列印 (SLA/SLS)' },
    { id: 'sheet_metal',  name: '鈑金成型' },
    { id: 'casting',      name: '壓鑄' },
  ],
  finishes: [
    { id: 'anodizing',    name: '陽極處理' },
    { id: 'powder_coat',  name: '粉體塗裝' },
    { id: 'electroplating', name: '電鍍' },
    { id: 'polishing',    name: '拋光' },
    { id: 'sandblasting', name: '噴砂' },
    { id: 'as_machined',  name: '機械面（不處理）' },
  ],
}

function ConfidenceBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color =
    pct >= 80 ? 'text-green-700 bg-green-100' :
    pct >= 60 ? 'text-yellow-700 bg-yellow-100' :
                'text-red-700 bg-red-100'
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${color}`}>
      信心度 {pct}%
    </span>
  )
}

export default function QuotePage() {
  const { user, loading } = useAuth()
  const [options, setOptions] = useState<OptionsResponse>(FALLBACK_OPTIONS)

  // Form state
  const [partName, setPartName]     = useState('')
  const [material, setMaterial]     = useState('')
  const [process, setProcess]       = useState('')
  const [finish, setFinish]         = useState('')
  const [quantity, setQuantity]     = useState(100)
  const [description, setDescription] = useState('')

  // Results
  const [result, setResult]   = useState<QuoteResponse | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState('')

  // Load options on mount
  useEffect(() => {
    if (!user) return
    optionsAPI
      .getAll()
      .then(setOptions)
      .catch(() => {
        // Silently fall back to hardcoded options
      })
  }, [user])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setQuoteError('')
    setResult(null)
    setQuoting(true)

    try {
      const data = await quoteAPI.generate({
        part_name: partName,
        material,
        process,
        finish,
        quantity,
        description: description || undefined,
      })
      setResult(data)
    } catch (err: unknown) {
      const apiErr = err as APIError
      setQuoteError(apiErr?.detail || '報價失敗，請稍後再試')
    } finally {
      setQuoting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-steel-50">
      <TopNav user={user} />

      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-steel-900">🤖 AI 智能報價</h1>
          <p className="text-steel-500 text-sm mt-1">
            填寫零件規格，Gemini 2.5 Flash 生成精準報價
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Quote Form ── */}
          <div className="card p-6">
            <h2 className="font-semibold text-steel-800 mb-5 pb-3 border-b border-steel-100">
              零件規格
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Part Name */}
              <div>
                <label className="form-label" htmlFor="part_name">
                  零件名稱 <span className="text-red-500">*</span>
                </label>
                <input
                  id="part_name"
                  type="text"
                  required
                  className="input-field"
                  placeholder="例：CNC 精密軸承座"
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                />
              </div>

              {/* Material */}
              <div>
                <label className="form-label" htmlFor="material">
                  材料 <span className="text-red-500">*</span>
                </label>
                <select
                  id="material"
                  required
                  className="input-field"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                >
                  <option value="">請選擇材料</option>
                  {options.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Process */}
              <div>
                <label className="form-label" htmlFor="process">
                  加工工藝 <span className="text-red-500">*</span>
                </label>
                <select
                  id="process"
                  required
                  className="input-field"
                  value={process}
                  onChange={(e) => setProcess(e.target.value)}
                >
                  <option value="">請選擇加工方式</option>
                  {options.processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Surface Finish */}
              <div>
                <label className="form-label" htmlFor="finish">
                  表面處理 <span className="text-red-500">*</span>
                </label>
                <select
                  id="finish"
                  required
                  className="input-field"
                  value={finish}
                  onChange={(e) => setFinish(e.target.value)}
                >
                  <option value="">請選擇表面處理</option>
                  {options.finishes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quantity */}
              <div>
                <label className="form-label" htmlFor="quantity">
                  數量 <span className="text-red-500">*</span>
                </label>
                <input
                  id="quantity"
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  className="input-field"
                  placeholder="100"
                  value={quantity}
                  onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
                />
              </div>

              {/* Description */}
              <div>
                <label className="form-label" htmlFor="description">
                  補充說明（選填）
                </label>
                <textarea
                  id="description"
                  rows={3}
                  className="input-field resize-none"
                  placeholder="公差要求、特殊規格、參考圖紙說明等…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {quoteError && (
                <div className="error-banner">
                  <span>⚠</span>
                  <span>{quoteError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={quoting}
                className="btn-accent w-full"
              >
                {quoting && <span className="spinner" />}
                {quoting ? 'AI 計算報價中…' : '🚀 生成 AI 報價'}
              </button>
            </form>
          </div>

          {/* ── Quote Result ── */}
          <div>
            {!result && !quoting && (
              <div className="card p-6 flex flex-col items-center justify-center text-center min-h-64 text-steel-400">
                <p className="text-5xl mb-4">💡</p>
                <p className="font-medium text-steel-500">填寫左側規格後</p>
                <p className="text-sm mt-1">AI 報價結果將顯示在此</p>
              </div>
            )}

            {quoting && (
              <div className="card p-6 flex flex-col items-center justify-center min-h-64 text-steel-500">
                <span className="spinner w-8 h-8 mb-4" />
                <p className="font-medium">Gemini 2.5 Flash 分析中…</p>
                <p className="text-sm mt-1 text-steel-400">通常需要 3–8 秒</p>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                {/* Price Summary */}
                <div className="card p-6 border-l-4 border-amber-400">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <p className="text-xs text-steel-500 uppercase tracking-wide font-semibold mb-1">
                        AI 報價結果
                      </p>
                      <p className="text-4xl font-bold text-steel-900">
                        {result.currency}{' '}
                        {result.unit_price.toLocaleString('zh-TW', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        <span className="text-lg font-normal text-steel-500"> /件</span>
                      </p>
                      <p className="text-steel-500 text-sm mt-1">
                        合計{' '}
                        <span className="font-semibold text-steel-900">
                          {result.currency}{' '}
                          {result.total_price.toLocaleString('zh-TW', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                        （{quantity.toLocaleString()} 件）
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <ConfidenceBadge score={result.confidence_score} />
                      <span className="text-xs text-steel-500">
                        交期 {result.lead_time_days} 天
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cost Breakdown */}
                {result.breakdown && (
                  <div className="card p-5">
                    <h3 className="font-semibold text-steel-800 mb-3 text-sm">成本拆解</h3>
                    <div className="space-y-2">
                      {[
                        { label: '材料成本', value: result.breakdown.material_cost },
                        { label: '加工成本', value: result.breakdown.process_cost },
                        { label: '表面處理', value: result.breakdown.finish_cost },
                        { label: '管銷費用', value: result.breakdown.overhead },
                        { label: '利潤', value: result.breakdown.profit_margin },
                      ].map(({ label, value }) => (
                        <div key={label} className="flex items-center justify-between text-sm">
                          <span className="text-steel-600">{label}</span>
                          <span className="font-mono text-steel-900 font-medium">
                            {result.currency} {value.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* AI Notes */}
                {result.ai_notes && (
                  <div className="card p-5 bg-steel-900 text-steel-100">
                    <h3 className="font-semibold text-amber-400 mb-2 text-sm">🤖 AI 分析備註</h3>
                    <p className="text-sm leading-relaxed text-steel-300">
                      {result.ai_notes}
                    </p>
                  </div>
                )}

                {/* Alternatives */}
                {result.alternatives && result.alternatives.length > 0 && (
                  <div className="card p-5">
                    <h3 className="font-semibold text-steel-800 mb-3 text-sm">
                      💡 替代方案
                    </h3>
                    <div className="space-y-3">
                      {result.alternatives.map((alt, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-4 py-2 border-b border-steel-50 last:border-0"
                        >
                          <p className="text-sm text-steel-700">{alt.description}</p>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-mono font-semibold text-steel-900">
                              {result.currency} {alt.unit_price.toFixed(2)}
                            </p>
                            <p className="text-xs text-green-600">
                              省 {alt.savings_percent.toFixed(0)}%
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Re-quote button */}
                <button
                  onClick={() => setResult(null)}
                  className="btn-secondary w-full"
                >
                  重新報價
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
