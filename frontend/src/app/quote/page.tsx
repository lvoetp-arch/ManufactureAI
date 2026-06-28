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

  const [materials, setMaterials] = useState<MaterialOption[]>([])
  const [processes, setProcesses] = useState<ProcessOption[]>([])
  const [finishes, setFinishes]   = useState<FinishOption[]>([])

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

  const [emailLogId, setEmailLogId] = useState<string | null>(null)
  const [hasEmailAttachments, setHasEmailAttachments] = useState(false)

  const [result, setResult]         = useState<QuoteResponse | null>(null)
  const [quoting, setQuoting]       = useState(false)
  const [quoteError, setQuoteError] = useState('')

  const [showUpgrade, setShowUpgrade]   = useState(false)
  const [upgradeUsed, setUpgradeUsed]   = useState(0)
  const [upgradeLimit, setUpgradeLimit] = useState(5)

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

    if (pn || mat || qty || proc) {
      setEmailHint({
        product_name: pn ?? undefined,
        material: mat ?? undefined,
        quantity: qty ? Number(qty) : undefined,
        processes: proc ?? undefined,
        dimensions: (len && wid) ? `${len} × ${wid}${hei ? ` × ${hei}` : ''} mm` : undefined,
        hasAttachments: hasAtt === 'true',
      })
      if (pn) setProductName(pn)
      if (qty) setQuantity(Number(qty))
      if (len) setLengthMm(Number(len))
      if (wid) setWidthMm(Number(wid))
      if (hei) setHeightMm(Number(hei))
    }
    if (logId) {
      setEmailLogId(logId)
      setHasEmailAttachments(hasAtt === 'true')
    }
  }, [])

  useEffect(() => {
    optionsAPI.getAll().then(opts => {
      setMaterials(opts.materials)
      setProcesses(opts.processes)
      setFinishes(opts.finishes)

      if (emailHint?.material) {
        const m = opts.materials.find((m: MaterialOption) =>
          m.name.toLowerCase().includes(emailHint.material!.toLowerCase())
        )
        if (m) setMaterialId(m.id)
      }

      if (emailHint?.processes) {
        const matched: number[] = []
        for (const proc of opts.processes) {
          if (emailHint.processes!.toLowerCase().includes(proc.name.toLowerCase())) {
            matched.push(proc.id)
          }
        }
        if (matched.length > 0) setProcessIds(matched)
      }
    }).catch(() => {})
  }, [emailHint])

  function toggleProcess(id: number) {
    setProcessIds(prev =>
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    )
  }

  function toggleFinish(id: number) {
    setFinishIds(prev =>
      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
    )
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setQuoting(true)
    setQuoteError('')
    setResult(null)

    const fd = new FormData()
    fd.append('product_name', productName)
    if (materialId !== '') fd.append('material_id', String(materialId))
    processIds.forEach(id => fd.append('process_ids', String(id)))
    finishIds.forEach(id  => fd.append('finish_ids',  String(id)))
    fd.append('quantity', String(quantity))
    if (lengthMm !== '') fd.append('length_mm', String(lengthMm))
    if (widthMm  !== '') fd.append('width_mm',  String(widthMm))
    if (heightMm !== '') fd.append('height_mm', String(heightMm))
    if (drawing) fd.append('drawing', drawing)
    if (stepFile) fd.append('step_file', stepFile)
    if (emailLogId) fd.append('email_log_id', emailLogId)

    try {
      const res = await quoteAPI.create(fd)
      setResult(res)
    } catch (err: unknown) {
      if (isQuotaExceeded(err)) {
        setUpgradeUsed(err.used)
        setUpgradeLimit(err.limit)
        setShowUpgrade(true)
      } else {
        const e = err as APIError
        setQuoteError(e?.detail || '報價失敗，請稍後再試')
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
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-main)' }}>AI 快速報價</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-sub)' }}>輸入零件規格，Gemini AI 秒速生成精準報價</p>
        </div>

        {/* Email RFQ 帶入提示 */}
        {emailHint && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 mb-6 text-sm">
            <p className="text-amber-300 font-semibold mb-1">📧 已從 Email 帶入詢價資訊</p>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-amber-200/80 text-xs">
              {emailHint.product_name && <span>品名：{emailHint.product_name}</span>}
              {emailHint.material     && <span>材質：{emailHint.material}</span>}
              {emailHint.quantity     && <span>數量：{emailHint.quantity}</span>}
              {emailHint.processes    && <span>加工：{emailHint.processes}</span>}
              {emailHint.dimensions   && <span>尺寸：{emailHint.dimensions}</span>}
            </div>
            {emailHint.hasAttachments && (
              <p className="text-green-300 text-xs mt-1.5">
                ✅ Email 附件將由後端自動解析（含 STEP/圖面）
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* ── 左：輸入表單 ── */}
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* 品名 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                零件名稱 / 品名 *
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={e => setProductName(e.target.value)}
                placeholder="例：精密軸承座、齒輪箱蓋板"
                className="input-field w-full"
              />
            </div>

            {/* 材質 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                材質
              </label>
              <select
                value={materialId}
                onChange={e => setMaterialId(e.target.value ? Number(e.target.value) : '')}
                className="input-field w-full"
              >
                <option value="">— 未指定 —</option>
                {materials.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            {/* 加工方式 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'var(--text-sub)' }}>
                加工方式（可複選）
              </label>
              <div className="flex flex-wrap gap-2">
                {processes.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProcess(p.id)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      processIds.includes(p.id)
                        ? 'bg-amber-400 text-steel-900 border-amber-400 font-medium'
                        : 'border-steel-200 text-steel-600 hover:border-amber-300 hover:text-amber-700'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 表面處理 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'var(--text-sub)' }}>
                表面處理（可複選）
              </label>
              <div className="flex flex-wrap gap-2">
                {finishes.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFinish(f.id)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      finishIds.includes(f.id)
                        ? 'bg-amber-400 text-steel-900 border-amber-400 font-medium'
                        : 'border-steel-200 text-steel-600 hover:border-amber-300 hover:text-amber-700'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 數量 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                數量（件）
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={e => setQuantity(Number(e.target.value))}
                className="input-field w-full"
              />
            </div>

            {/* 尺寸 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                外觀尺寸（mm）
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: '長', val: lengthMm, set: setLengthMm },
                  { label: '寬', val: widthMm,  set: setWidthMm  },
                  { label: '高', val: heightMm, set: setHeightMm },
                ].map(({ label, val, set }) => (
                  <div key={label}>
                    <p className="text-xs text-steel-400 mb-0.5">{label}</p>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={val}
                      onChange={e => set(e.target.value ? Number(e.target.value) : '')}
                      placeholder="0"
                      className="input-field w-full text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 圖面上傳 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                工程圖面（PDF / PNG，選填）
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={e => setDrawing(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-3 border-2 border-dashed border-steel-200 rounded-xl text-sm text-steel-500 hover:border-amber-300 hover:text-amber-600 transition-colors"
              >
                {drawing ? `📄 ${drawing.name}` : '點擊上傳圖面'}
              </button>
              {drawing && (
                <button type="button" onClick={() => setDrawing(null)} className="text-xs text-red-400 mt-1">移除</button>
              )}
            </div>

            {/* STEP 上傳 */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-sub)' }}>
                3D 模型（STEP / STP，選填）
              </label>
              <input
                ref={stepRef}
                type="file"
                accept=".step,.stp,.STEP,.STP"
                onChange={e => setStepFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              {hasEmailAttachments ? (
                <div className="w-full py-3 border-2 border-dashed border-green-300 rounded-xl text-sm text-green-600 text-center">
                  ✅ Email 附件將由系統自動帶入，無需手動上傳
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => stepRef.current?.click()}
                  className="w-full py-3 border-2 border-dashed border-steel-200 rounded-xl text-sm text-steel-500 hover:border-amber-300 hover:text-amber-600 transition-colors"
                >
                  {stepFile ? `⚙️ ${stepFile.name}` : '點擊上傳 STEP 檔案'}
                </button>
              )}
              {stepFile && !hasEmailAttachments && (
                <button type="button" onClick={() => setStepFile(null)} className="text-xs text-red-400 mt-1">移除</button>
              )}
            </div>

            {/* 送出 */}
            {quoteError && (
              <div className="error-banner">{quoteError}</div>
            )}

            <button
              type="submit"
              disabled={quoting || !productName}
              className="w-full btn-accent py-3 text-base font-semibold disabled:opacity-50"
            >
              {quoting ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="spinner" /> 報價中…
                </span>
              ) : '⚡ 立即 AI 報價'}
            </button>
          </form>

          {/* ── 右：結果 ── */}
          <div>
            {!result && !quoting && (
              <div className="h-full flex flex-col items-center justify-center text-center" style={{ color: 'var(--text-sub)', minHeight: 300 }}>
                <div className="text-6xl mb-4">🤖</div>
                <p className="font-medium text-lg" style={{ color: 'var(--text-main)' }}>填寫左側表單</p>
                <p className="text-sm mt-1">AI 將分析製程難度、材料成本、加工時間，生成精準報價</p>
              </div>
            )}

            {quoting && (
              <div className="h-full flex flex-col items-center justify-center" style={{ minHeight: 300 }}>
                <span className="spinner text-amber-400" style={{ width: 40, height: 40, borderWidth: 4 }} />
                <p className="mt-4 text-sm font-medium" style={{ color: 'var(--text-sub)' }}>Gemini AI 分析中…</p>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                {/* 報價結果 */}
                {(() => {
                  let ai: Record<string, string> = {}
                  try { ai = JSON.parse(result.ai_output) } catch { ai = { quote_range: result.ai_output } }

                  return (
                    <>
                      {/* 數字卡 */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl p-4" style={{ background: 'var(--primary-dim)', border: '1px solid rgba(124,106,247,0.2)' }}>
                          <p className="text-xs mb-1" style={{ color: 'var(--text-sub)' }}>單件成本</p>
                          <p className="text-2xl font-bold" style={{ color: 'var(--number)' }}>
                            NT$ {result.unit_price.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl p-4" style={{ background: 'var(--primary-dim)', border: '1px solid rgba(124,106,247,0.2)' }}>
                          <p className="text-xs mb-1" style={{ color: 'var(--text-sub)' }}>總生產成本</p>
                          <p className="text-2xl font-bold" style={{ color: 'var(--number)' }}>
                            NT$ {result.total_price.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {/* STEP 解析 */}
                      {result.step_analysis && (
                        <div className="rounded-xl p-4" style={{ background: 'var(--card)', border: '1px solid var(--card-border)' }}>
                          <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-sub)' }}>⚙️ 3D 模型解析</p>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            {[
                              { label: '體積', value: `${result.step_analysis.volume_cm3?.toFixed(2)} cm³` },
                              { label: '表面積', value: `${result.step_analysis.surface_area_cm2?.toFixed(2)} cm²` },
                              { label: '孔數', value: `${result.step_analysis.hole_count ?? '—'} 個` },
                            ].map(({ label, value }) => (
                              <div key={label} className="rounded-lg p-2 text-center" style={{ background: 'rgba(255,255,255,0.04)' }}>
                                <p style={{ color: 'var(--text-sub)' }}>{label}</p>
                                <p className="font-semibold mt-0.5" style={{ color: 'var(--text-main)' }}>{value}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* AI 分析內容 */}
                      {[
                        { key: 'quote_range',   label: '📊 報價建議範圍',   bg: 'var(--card)',       border: 'var(--card-border)' },
                        { key: 'process_risk',  label: '⚠️ 製程風險提示',   bg: 'rgba(239,68,68,0.07)', border: 'rgba(239,68,68,0.15)' },
                        { key: 'suggestions',   label: '💡 建議注意事項',   bg: 'var(--accent-dim)', border: 'rgba(78,205,196,0.2)' },
                        { key: 'material_note', label: '🧪 材料備注',       bg: 'var(--card)',       border: 'var(--card-border)' },
                      ].filter(({ key }) => ai[key]).map(({ key, label, bg, border }) => {
                        const renderMd = (text: string) => ({
                          __html: text.trim()
                            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                            .replace(/^\* /gm, '')
                            .replace(/\n/g, '<br/>')
                        })
                        return (
                          <div key={key} className="rounded-xl p-4" style={{ background: bg, border: `1px solid ${border}` }}>
                            <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-sub)' }}>{label}</p>
                            <div className="text-sm leading-relaxed" style={{ color: 'var(--text-main)' }}
                              dangerouslySetInnerHTML={renderMd(ai[key])} />
                          </div>
                        )
                      })}

                      {/* 儲存按鈕 */}
                      <div className="flex gap-3 pt-2">
                        <button
                          onClick={async () => {
                            try { await quoteAPI.downloadPDF(result.id) }
                            catch { alert('PDF 下載失敗') }
                          }}
                          className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors"
                          style={{ background: 'var(--card)', border: '1px solid var(--card-border)', color: 'var(--text-main)' }}
                        >
                          ↓ 下載報價單 PDF
                        </button>
                        <button
                          onClick={() => {
                            setResult(null)
                            setProductName('')
                            setMaterialId('')
                            setProcessIds([])
                            setFinishIds([])
                            setQuantity(100)
                            setLengthMm('')
                            setWidthMm('')
                            setHeightMm('')
                            setDrawing(null)
                            setStepFile(null)
                            setEmailHint(null)
                          }}
                          className="px-4 py-2.5 rounded-xl text-sm transition-colors"
                          style={{ background: 'var(--primary)', color: '#fff', border: 'none', cursor: 'pointer' }}
                        >
                          重新報價
                        </button>
                      </div>
                    </>
                  )
                })()}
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
