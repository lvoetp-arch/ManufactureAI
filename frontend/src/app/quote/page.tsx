'use client'

import { useState, useEffect, useRef, FormEvent, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import AppShell from '@/components/AppShell'
import { quoteAPI, optionsAPI } from '@/lib/api'
import type { QuotaExceededError } from '@/lib/api'
import UpgradeModal from '@/components/UpgradeModal'
import type { QuoteResponse, MaterialOption, ProcessOption, FinishOption, APIError } from '@/types'

function isQuotaExceeded(err: unknown): err is QuotaExceededError {
  return typeof err === 'object' && err !== null && (err as QuotaExceededError).isQuotaExceeded === true
}

// useSearchParams 需要被 Suspense 包裹，抽出內層 component
function QuotePageInner() {
  const { user, loading } = useAuth()
  const searchParams = useSearchParams()

  // 選單資料
  const [materials, setMaterials] = useState<MaterialOption[]>([])
  const [processes, setProcesses] = useState<ProcessOption[]>([])
  const [finishes, setFinishes]   = useState<FinishOption[]>([])

  // 表單欄位
  const [productName, setProductName] = useState('')
  const [materialId, setMaterialId]   = useState<number | ''>('')
  const [processIds, setProcessIds]   = useState<number[]>([])
  const [finishIds, setFinishIds]     = useState<number[]>([])
  const [quantity, setQuantity]       = useState(100)
  const [lengthMm, setLengthMm]       = useState<number | ''>('')
  const [widthMm, setWidthMm]         = useState<number | ''>('')
  const [heightMm, setHeightMm]       = useState<number | ''>('')
  const [drawing, setDrawing]         = useState<File | null>(null)
  const [stepFile, setStepFile]       = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const stepRef = useRef<HTMLInputElement>(null)

  // email_log_id（從 Email RFQ 確認後跳轉帶入，後端直接從 Storage 抓附件）
  const [emailLogId, setEmailLogId] = useState<string | null>(null)
  const [hasEmailAttachments, setHasEmailAttachments] = useState(false)

  // 結果
  const [result, setResult]         = useState<QuoteResponse | null>(null)
  const [quoting, setQuoting]       = useState(false)
  const [quoteError, setQuoteError] = useState('')

  // ★ 升級 Modal
  const [showUpgrade, setShowUpgrade]   = useState(false)
  const [upgradeUsed, setUpgradeUsed]   = useState(0)
  const [upgradeLimit, setUpgradeLimit] = useState(5)

  // URL 參數帶入（從 Email RFQ 確認後跳轉過來）
  const [emailHint, setEmailHint] = useState<{
    product_name?: string; material?: string; quantity?: number; processes?: string; dimensions?: string; hasAttachments?: boolean
  } | null>(null)

  useEffect(() => {
    const pn    = searchParams.get('product_name')
    const mat   = searchParams.get('material')
    const qty   = searchParams.get('quantity')
    const proc  = searchParams.get('processes')
    const len   = searchParams.get('length_mm')
    const wid   = searchParams.get('width_mm')
    const hei   = searchParams.get('height_mm')
    const logId = searchParams.get('email_log_id')
    const hasAtt = searchParams.get('has_attachments')

    if (pn || mat || qty || proc || len || wid || hei || logId) {
      if (pn)  setProductName(pn)
      if (qty) setQuantity(parseInt(qty) || 100)
      if (len) setLengthMm(parseFloat(len))
      if (wid) setWidthMm(parseFloat(wid))
      if (hei) setHeightMm(parseFloat(hei))
      if (logId) {
        setEmailLogId(logId)
        setHasEmailAttachments(hasAtt === 'true')
      }
      setEmailHint({
        product_name:   pn ?? undefined,
        material:       mat ?? undefined,
        quantity:       qty ? parseInt(qty) : undefined,
        processes:      proc ?? undefined,
        dimensions:     (len && wid && hei) ? `${len} x ${wid} x ${hei} mm` : undefined,
        hasAttachments: hasAtt === 'true',
      })
    }
  }, [searchParams])

  // 自動匹配材質
  useEffect(() => {
    if (!materials.length) return
    const mat = searchParams.get('material')
    if (!mat || materialId) return
    const normalized = mat.toLowerCase().replace(/[\s\-_]/g, '')
    const matched = materials.find(m => {
      const n = m.name.toLowerCase().replace(/[\s\-_]/g, '')
      return n.includes(normalized) || normalized.includes(n)
    })
    if (matched) setMaterialId(matched.id)
  }, [materials, searchParams])

  // 自動匹配製程
  useEffect(() => {
    if (!processes.length) return
    const proc = searchParams.get('processes')
    if (!proc || processIds.length) return
    const keywords = proc.toLowerCase().split(/[,，、\s]+/).filter(Boolean)
    const matched = processes
      .filter(p => keywords.some(k => p.name.toLowerCase().includes(k) || k.includes(p.name.toLowerCase())))
      .map(p => p.id)
    if (matched.length) setProcessIds(matched)
  }, [processes, searchParams])

  // 自動匹配表面處理
  useEffect(() => {
    if (!finishes.length) return
    const finish = searchParams.get('surface_finish')
    if (!finish || finishIds.length) return
    const keywords = finish.toLowerCase().split(/[,，、\s]+/).filter(Boolean)
    const matched = finishes
      .filter(f => keywords.some(k => f.name.toLowerCase().includes(k) || k.includes(f.name.toLowerCase())))
      .map(f => f.id)
    if (matched.length) setFinishIds(matched)
  }, [finishes, searchParams])

  // 載入材質清單
  useEffect(() => {
    if (!user) return
    optionsAPI.getMaterials().then((res) => setMaterials(res.materials ?? []))
  }, [user])

  // 根據材質載入製程 & 表面處理
  useEffect(() => {
    if (!materialId) {
      setProcesses([])
      setFinishes([])
      setProcessIds([])
      setFinishIds([])
      return
    }
    optionsAPI.getByMaterial(materialId).then((res) => {
      setProcesses(res.processes ?? [])
      setFinishes(res.finishes ?? [])
      setProcessIds([])
      setFinishIds([])
    })
  }, [materialId])

  function toggleProcess(id: number) {
    setProcessIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  function toggleFinish(id: number) {
    setFinishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!materialId)           { setQuoteError('請選擇材質'); return }
    if (processIds.length === 0) { setQuoteError('請至少選擇一種製程'); return }
    if (finishIds.length === 0)  { setQuoteError('請至少選擇一種表面處理'); return }

    setQuoteError('')
    setResult(null)
    setQuoting(true)

    try {
      const data = await quoteAPI.generate(
        {
          product_name: productName,
          material_id:  materialId as number,
          process_ids:  processIds,
          finish_ids:   finishIds,
          quantity,
          length_mm: lengthMm !== '' ? Number(lengthMm) : undefined,
          width_mm:  widthMm  !== '' ? Number(widthMm)  : undefined,
          height_mm: heightMm !== '' ? Number(heightMm) : undefined,
        },
        drawing ?? undefined,
        stepFile ?? undefined,
        emailLogId ?? undefined,
      )
      setResult(data)
    } catch (err: unknown) {
      // ★ 402 Quota exceeded → UpgradeModal
      if (isQuotaExceeded(err)) {
        setUpgradeUsed(err.used)
        setUpgradeLimit(err.limit)
        setShowUpgrade(true)
      } else {
        const apiErr = err as APIError
        setQuoteError(apiErr?.detail || '報價失敗，請稍後再試')
      }
    } finally {
      setQuoting(false)
    }
  }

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

      {/* ★ 升級 Modal */}
      {showUpgrade && (
        <UpgradeModal
          used={upgradeUsed}
          limit={upgradeLimit}
          onClose={() => setShowUpgrade(false)}
        />
      )}

      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-main)' }}>🤖 AI 智能報價</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-sub)' }}>
            填寫零件規格，Gemini 2.5 Flash 生成精準報價
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── 表單 ── */}
          <div className="card p-6">
            <h2 className="font-semibold text-steel-800 mb-5 pb-3 border-b border-steel-100">
              零件規格
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">

              {emailHint && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-amber-700 text-xs font-semibold mb-2">✦ 從 Email 詢價帶入資訊，請選擇材質、製程及表面處理</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-amber-800">
                    {emailHint.product_name && <span>品名：{emailHint.product_name}</span>}
                    {emailHint.material     && <span>材質參考：{emailHint.material}</span>}
                    {emailHint.quantity     && <span>數量：{emailHint.quantity}</span>}
                    {emailHint.processes    && <span>加工：{emailHint.processes}</span>}
                    {emailHint.dimensions   && <span>尺寸：{emailHint.dimensions}（已帶入）</span>}
                  </div>
                  {emailHint.hasAttachments && emailLogId ? (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-2.5 py-1.5">
                      <span>✅</span>
                      <span>圖紙 / 3D 檔已由後端自動帶入（無需手動上傳）</span>
                    </div>
                  ) : (
                    <p className="text-amber-500 text-xs mt-2">⚠️ 如信件含圖紙或 3D 檔附件請手動上傳</p>
                  )}
                </div>
              )}

              <div>
                <label className="form-label" htmlFor="product_name">
                  零件名稱 <span className="text-red-500">*</span>
                </label>
                <input
                  id="product_name"
                  type="text"
                  required
                  className="input-field"
                  placeholder="例：CNC 精密軸承座"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                />
              </div>

              <div>
                <label className="form-label" htmlFor="material">
                  材質 <span className="text-red-500">*</span>
                </label>
                <select
                  id="material"
                  className="input-field"
                  value={materialId}
                  onChange={(e) => setMaterialId(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">請選擇材質</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>

              {processes.length > 0 && (
                <div>
                  <label className="form-label">
                    加工製程 <span className="text-red-500">*</span>
                    <span className="text-steel-400 font-normal ml-1">（可多選）</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {processes.map((p) => (
                      <label
                        key={p.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${
                          processIds.includes(p.id)
                            ? 'border-amber-400 bg-amber-50 text-amber-800'
                            : 'border-steel-200 hover:border-steel-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={processIds.includes(p.id)}
                          onChange={() => toggleProcess(p.id)}
                        />
                        <span className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center ${
                          processIds.includes(p.id) ? 'bg-amber-400 border-amber-400' : 'border-steel-300'
                        }`}>
                          {processIds.includes(p.id) && (
                            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        {p.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {finishes.length > 0 && (
                <div>
                  <label className="form-label">
                    表面處理 <span className="text-red-500">*</span>
                    <span className="text-steel-400 font-normal ml-1">（可多選）</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {finishes.map((f) => (
                      <label
                        key={f.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${
                          finishIds.includes(f.id)
                            ? 'border-amber-400 bg-amber-50 text-amber-800'
                            : 'border-steel-200 hover:border-steel-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={finishIds.includes(f.id)}
                          onChange={() => toggleFinish(f.id)}
                        />
                        <span className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center ${
                          finishIds.includes(f.id) ? 'bg-amber-400 border-amber-400' : 'border-steel-300'
                        }`}>
                          {finishIds.includes(f.id) && (
                            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        {f.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="form-label" htmlFor="quantity">
                  數量 <span className="text-red-500">*</span>
                </label>
                <input
                  id="quantity"
                  type="number"
                  required
                  min={1}
                  className="input-field"
                  value={quantity}
                  onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
                />
              </div>

              <div>
                <label className="form-label">
                  尺寸 mm
                  <span className="text-steel-400 font-normal ml-1">（選填，提升估算精度）</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { label: '長', value: lengthMm, set: setLengthMm },
                    { label: '寬', value: widthMm,  set: setWidthMm  },
                    { label: '高', value: heightMm, set: setHeightMm },
                  ] as const).map(({ label, value, set }) => (
                    <input
                      key={label}
                      type="number"
                      min={0}
                      step={0.1}
                      className="input-field"
                      placeholder={label}
                      value={value}
                      onChange={(e) => (set as (v: number | '') => void)(e.target.value ? Number(e.target.value) : '')}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">
                    圖紙
                    <span className="text-steel-400 font-normal ml-1">（JPG / PNG / PDF）</span>
                  </label>
                  <div
                    className={`border-2 border-dashed rounded-lg p-3 text-center cursor-pointer transition-colors min-h-[72px] flex flex-col items-center justify-center ${
                      hasEmailAttachments && !drawing
                        ? 'border-green-300 bg-green-50'
                        : 'border-steel-200 hover:border-amber-400'
                    }`}
                    onClick={() => fileRef.current?.click()}
                  >
                    {drawing ? (
                      <>
                        <p className="text-xs text-steel-700 truncate w-full text-center">📄 {drawing.name}</p>
                        <button
                          type="button"
                          className="text-xs text-red-500 hover:underline mt-1"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDrawing(null)
                            if (fileRef.current) fileRef.current.value = ''
                          }}
                        >
                          移除
                        </button>
                      </>
                    ) : hasEmailAttachments ? (
                      <>
                        <p className="text-lg">✅</p>
                        <p className="text-xs text-green-600 mt-0.5 font-medium">已自動帶入</p>
                        <p className="text-xs text-steel-400">點擊可覆蓋上傳</p>
                      </>
                    ) : (
                      <>
                        <p className="text-2xl">🖼️</p>
                        <p className="text-xs text-steel-400 mt-1">點擊上傳圖紙</p>
                        <p className="text-xs text-steel-300">AI 可分析內容</p>
                      </>
                    )}
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="hidden"
                    onChange={(e) => setDrawing(e.target.files?.[0] ?? null)}
                  />
                </div>

                <div>
                  <label className="form-label">
                    3D 檔
                    <span className="text-steel-400 font-normal ml-1">（STEP / STP）</span>
                  </label>
                  <div
                    className={`border-2 border-dashed rounded-lg p-3 text-center cursor-pointer transition-colors min-h-[72px] flex flex-col items-center justify-center ${
                      hasEmailAttachments && !stepFile
                        ? 'border-green-300 bg-green-50'
                        : 'border-steel-200 hover:border-blue-400'
                    }`}
                    onClick={() => stepRef.current?.click()}
                  >
                    {stepFile ? (
                      <>
                        <p className="text-xs text-steel-700 truncate w-full text-center">📦 {stepFile.name}</p>
                        <button
                          type="button"
                          className="text-xs text-red-500 hover:underline mt-1"
                          onClick={(e) => {
                            e.stopPropagation()
                            setStepFile(null)
                            if (stepRef.current) stepRef.current.value = ''
                          }}
                        >
                          移除
                        </button>
                      </>
                    ) : hasEmailAttachments ? (
                      <>
                        <p className="text-lg">✅</p>
                        <p className="text-xs text-green-600 mt-0.5 font-medium">已自動帶入</p>
                        <p className="text-xs text-steel-400">點擊可覆蓋上傳</p>
                      </>
                    ) : (
                      <>
                        <p className="text-2xl">📦</p>
                        <p className="text-xs text-steel-400 mt-1">點擊上傳 3D 檔</p>
                        <p className="text-xs text-steel-300">自動計算體積重量</p>
                      </>
                    )}
                  </div>
                  <input
                    ref={stepRef}
                    type="file"
                    accept=".step,.stp,.STEP,.STP"
                    className="hidden"
                    onChange={(e) => setStepFile(e.target.files?.[0] ?? null)}
                  />
                </div>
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

          {/* ── 結果區 ── */}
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
                <p className="text-sm mt-1 text-steel-400">通常需要 5–15 秒</p>
                {emailLogId && (
                  <p className="text-xs text-green-600 mt-2">📎 正在讀取 Email 附件進行分析</p>
                )}
              </div>
            )}

            {result && (
              <div className="space-y-4">
                {(result as any).attachment_source && (result as any).attachment_source !== 'none' && (
                  <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-2 text-xs text-green-700">
                    📎 附件來源：{(result as any).attachment_source === 'upload' ? '手動上傳' : `Email 附件（${(result as any).attachment_source}）`}
                  </div>
                )}

                <div className="card p-6 border-l-4 border-amber-400">
                  <p className="text-xs text-steel-500 font-semibold tracking-wide mb-4">
                    {result.material} &times; {result.quantity.toLocaleString()} 件
                  </p>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-steel-50 rounded-lg p-3">
                      <p className="text-xs text-steel-400 mb-1">單件生產成本（不含模具）</p>
                      <p className="text-2xl font-bold text-steel-900">
                        NT$ {result.unit_cost.toLocaleString()}
                      </p>
                      <p className="text-xs text-steel-400 mt-1">/件</p>
                    </div>
                    <div className="bg-amber-50 rounded-lg p-3">
                      <p className="text-xs text-steel-400 mb-1">總生產成本（{result.quantity.toLocaleString()} 件）</p>
                      <p className="text-2xl font-bold text-amber-600">
                        NT$ {result.estimated_cost.toLocaleString()}
                      </p>
                      <p className="text-xs text-steel-400 mt-1">不含模具</p>
                    </div>
                  </div>

                  <div className="border-t border-steel-100 pt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-steel-400">總材料費</p>
                      <p className="font-medium text-steel-700">NT$ {result.mat_cost.toLocaleString()}</p>
                      <p className="text-steel-300">{result.quantity.toLocaleString()} 件合計</p>
                    </div>
                    {result.weight_g > 0 && (
                      <div>
                        <p className="text-steel-400">單件重量</p>
                        <p className="font-medium text-steel-700">{result.weight_g} g</p>
                      </div>
                    )}
                    <div>
                      <p className="text-steel-400">製程難度</p>
                      <p className="font-medium text-steel-700">&times;{result.difficulty}</p>
                    </div>
                  </div>

                  {result.has_tooling && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs space-y-1">
                      <p className="font-semibold text-amber-800">🔧 模具費（另計，不含在上述總價內）</p>
                      <div className="flex gap-4">
                        <div>
                          <span className="text-steel-500">公式估算：</span>
                          <span className="font-medium text-steel-800">
                            NT$ {result.tooling_low.toLocaleString()} – {result.tooling_high.toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <p className="text-steel-400">AI 報價建議範圍詳見下方【報價建議範圍】段落</p>
                    </div>
                  )}
                </div>

                {result.ai_output.quote_range && (
                  <div className="card p-5">
                    <h3 className="font-semibold text-steel-800 mb-3 text-sm">📊 報價建議範圍
                      <span className="ml-2 text-xs font-normal text-steel-400">Gemini 2.5 Flash 估算</span>
                    </h3>
                    <div
                      className="text-sm text-steel-700 leading-relaxed prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{
                        __html: result.ai_output.quote_range
                          .trim()
                          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                          .replace(/^\* /gm, '')
                          .replace(/\n/g, '<br/>')
                      }}
                    />
                  </div>
                )}

                {result.ai_output.process_risk && (
                  <div className="card p-5 border-l-4 border-red-300">
                    <h3 className="font-semibold text-red-700 mb-3 text-sm">⚠️ 製程風險提醒</h3>
                    <div
                      className="text-sm text-steel-700 leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: result.ai_output.process_risk
                          .trim()
                          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                          .replace(/^\* /gm, '')
                          .replace(/\n/g, '<br/>')
                      }}
                    />
                  </div>
                )}

                {result.ai_output.suggestions && (
                  <div className="card p-5 border-l-4 border-blue-300">
                    <h3 className="font-semibold text-blue-700 mb-3 text-sm">💡 建議注意事項</h3>
                    <div
                      className="text-sm text-steel-700 leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: result.ai_output.suggestions
                          .trim()
                          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                          .replace(/^\* /gm, '')
                          .replace(/\n/g, '<br/>')
                      }}
                    />
                  </div>
                )}

                {result.ai_output.drawing_analysis && (
                  <div className="card p-5 bg-steel-900">
                    <h3 className="font-semibold text-amber-400 mb-3 text-sm">🗂️ 圖紙 / 3D 檔分析</h3>
                    <div
                      className="text-sm text-steel-300 leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: result.ai_output.drawing_analysis
                          .trim()
                          .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white">$1</strong>')
                          .replace(/^\* /gm, '')
                          .replace(/\n/g, '<br/>')
                      }}
                    />
                  </div>
                )}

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
    </AppShell>
  )
}

export default function QuotePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    }>
      <QuotePageInner />
    </Suspense>
  )
}
