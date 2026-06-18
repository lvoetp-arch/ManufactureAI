'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/useAuth'
import { purchaseAPI, factoryAPI, productAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type {
  PurchaseOrder,
  PurchaseOrderCreate,
  PurchaseOrderItemCreate,
  Factory,
  Product,
  PurchaseStatus,
} from '@/types'

const STATUS_FLOW: PurchaseStatus[] = ['草稿', '已送出', '已收貨']

const STATUS_COLOR: Record<PurchaseStatus, string> = {
  草稿: 'bg-steel-100 text-steel-600',
  已送出: 'bg-blue-100 text-blue-700',
  已收貨: 'bg-green-100 text-green-700',
}

const STATUS_ICON: Record<PurchaseStatus, string> = {
  草稿: '📝',
  已送出: '📤',
  已收貨: '✅',
}

export default function PurchasesPage() {
  const { user, loading } = useAuth()
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')

  // 詳情面板
  const [selected, setSelected] = useState<PurchaseOrder | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // 新增 Modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [factories, setFactories] = useState<Factory[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [poForm, setPoForm] = useState<{ factory_id: string; notes: string }>({
    factory_id: '',
    notes: '',
  })
  const [items, setItems] = useState<(PurchaseOrderItemCreate & { product_name: string })[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // PDF 下載狀態
  const [pdfLoading, setPdfLoading] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    purchaseAPI
      .list()
      .then(setPurchases)
      .catch(() => setError('無法載入採購單清單'))
      .finally(() => setListLoading(false))
  }, [user])

  async function openAddModal() {
    setPoForm({ factory_id: '', notes: '' })
    setItems([])
    setFormError('')
    const [f, p] = await Promise.all([factoryAPI.list(), productAPI.list()])
    setFactories(f)
    setProducts(p)
    setShowAddModal(true)
  }

  function addItem() {
    if (products.length === 0) return
    const first = products[0]
    setItems(prev => [
      ...prev,
      {
        product_id: first.id,
        product_name: first.name,
        qty: 1,
        unit_price: first.price ?? 0,
      },
    ])
  }

  function updateItem(index: number, field: string, value: string | number) {
    setItems(prev =>
      prev.map((item, i) => {
        if (i !== index) return item
        if (field === 'product_id') {
          const p = products.find(p => p.id === value)
          return {
            ...item,
            product_id: value as string,
            product_name: p?.name ?? '',
            unit_price: p?.price ?? 0,
          }
        }
        return { ...item, [field]: value }
      })
    )
  }

  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const poTotal = items.reduce((sum, i) => sum + i.qty * i.unit_price, 0)

  async function handleCreate() {
    setFormError('')
    if (items.length === 0) {
      setFormError('請至少新增一個品項')
      return
    }
    setSubmitting(true)
    try {
      const payload: PurchaseOrderCreate = {
        factory_id: poForm.factory_id || undefined,
        notes: poForm.notes || undefined,
        items: items.map(({ product_id, qty, unit_price }) => ({ product_id, qty, unit_price })),
      }
      const created = await purchaseAPI.create(payload)
      setPurchases(prev => [created, ...prev])
      setShowAddModal(false)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '建立失敗，請稍後再試')
    } finally {
      setSubmitting(false)
    }
  }

  async function openDetail(po: PurchaseOrder) {
    setSelected(po)
    setDetailLoading(true)
    try {
      const full = await purchaseAPI.get(po.id)
      setSelected(full)
    } catch {
      // 保留列表資料
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleStatusChange(poId: string, newStatus: string) {
    const needConfirm = newStatus === '已收貨'
    if (needConfirm && !window.confirm('確認收貨後將自動更新庫存，確定要繼續嗎？')) return

    try {
      const updated = await purchaseAPI.updateStatus(poId, newStatus)
      setPurchases(prev =>
        prev.map(p => (p.id === updated.id ? { ...p, status: updated.status } : p))
      )
      if (selected?.id === poId)
        setSelected(prev => (prev ? { ...prev, status: updated.status } : prev))
    } catch {
      alert('更新狀態失敗')
    }
  }

  async function handleDownloadPDF(poId: string, e: React.MouseEvent) {
    e.stopPropagation()
    setPdfLoading(poId)
    try {
      await purchaseAPI.downloadPDF(poId)
    } catch {
      alert('PDF 下載失敗，請稍後再試')
    } finally {
      setPdfLoading(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    )
  }

  const totalAmount = purchases.reduce((s, p) => s + p.total_amount, 0)
  const pendingCount = purchases.filter(p => p.status === '已送出').length
  const receivedCount = purchases.filter(p => p.status === '已收貨').length

  return (
    <div className="min-h-screen bg-steel-50">
      <TopNav user={user} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-steel-900">採購單</h1>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="font-semibold text-steel-700">{purchases.length}</span> 筆 ·
              待收貨 <span className="font-semibold text-blue-600">{pendingCount}</span> 筆 ·
              已收貨 <span className="font-semibold text-green-600">{receivedCount}</span> 筆
            </p>
          </div>
          <button onClick={openAddModal} className="btn-accent px-4 py-2 text-sm">
            + 新增採購單
          </button>
        </div>

        {/* 統計卡片 */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="card p-4">
            <p className="text-xs text-steel-500 mb-1">採購總金額</p>
            <p className="text-xl font-bold text-steel-900">NT$ {totalAmount.toLocaleString()}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-steel-500 mb-1">待收貨</p>
            <p className="text-xl font-bold text-blue-600">{pendingCount} 筆</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-steel-500 mb-1">已完成收貨</p>
            <p className="text-xl font-bold text-green-600">{receivedCount} 筆</p>
          </div>
        </div>

        {error && <div className="error-banner mb-4">{error}</div>}

        {/* 主表格 */}
        {listLoading ? (
          <div className="flex justify-center py-16">
            <span className="spinner text-steel-400" />
          </div>
        ) : purchases.length === 0 ? (
          <div className="card p-12 text-center text-steel-400">
            <p className="text-4xl mb-3">🏭</p>
            <p className="font-medium text-steel-600">尚無採購單</p>
            <p className="text-sm mt-1">點擊右上角「新增採購單」開始建立</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-steel-50 border-b border-steel-100">
                <tr>
                  {['採購單號', '工廠', '狀態', '總金額', '建立日期', ''].map(h => (
                    <th
                      key={h}
                      className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-steel-50">
                {purchases.map(po => (
                  <tr
                    key={po.id}
                    className="hover:bg-amber-50 transition-colors cursor-pointer"
                    onClick={() => openDetail(po)}
                  >
                    <td className="px-5 py-4 font-mono text-xs text-steel-500">
                      PO-{po.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-5 py-4 font-medium text-steel-900">
                      {po.factory_name || <span className="text-steel-400">—</span>}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                          STATUS_COLOR[po.status as PurchaseStatus]
                        }`}
                      >
                        {STATUS_ICON[po.status as PurchaseStatus]} {po.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-medium text-steel-800">
                      NT$ {po.total_amount.toLocaleString()}
                    </td>
                    <td className="px-5 py-4 text-steel-500">
                      {new Date(po.created_at).toLocaleDateString('zh-TW')}
                    </td>
                    <td className="px-5 py-4 text-right space-x-3">
                      <button
                        onClick={e => handleDownloadPDF(po.id, e)}
                        disabled={pdfLoading === po.id}
                        className="text-xs text-steel-500 hover:text-steel-700 transition-colors font-medium"
                      >
                        {pdfLoading === po.id ? '⏳' : '↓ PDF'}
                      </button>
                      {(() => {
                        const idx = STATUS_FLOW.indexOf(po.status as PurchaseStatus)
                        const next = STATUS_FLOW[idx + 1]
                        return next ? (
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              handleStatusChange(po.id, next)
                            }}
                            className="text-xs text-amber-600 hover:text-amber-800 font-medium transition-colors"
                          >
                            → {next}
                          </button>
                        ) : null
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* ── 詳情側邊面板 ── */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/50 flex items-start justify-end z-50"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white w-full max-w-md h-full overflow-y-auto shadow-2xl p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-xs text-steel-400 font-mono">
                  PO-{selected.id.slice(0, 8).toUpperCase()}
                </p>
                <h2 className="font-bold text-steel-900 text-lg mt-0.5">採購單詳情</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={e => handleDownloadPDF(selected.id, e)}
                  disabled={pdfLoading === selected.id}
                  className="px-3 py-1.5 text-xs bg-steel-100 hover:bg-steel-200 text-steel-700 rounded-lg font-medium transition-colors"
                >
                  {pdfLoading === selected.id ? '產生中…' : '↓ 下載 PDF'}
                </button>
                <button
                  onClick={() => setSelected(null)}
                  className="text-steel-400 hover:text-steel-600 text-xl"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* 基本資訊 */}
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">工廠</p>
                <p className="font-medium text-steel-800 mt-0.5">
                  {selected.factory_name || '—'}
                </p>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">狀態</p>
                <span
                  className={`inline-flex mt-0.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                    STATUS_COLOR[selected.status as PurchaseStatus]
                  }`}
                >
                  {STATUS_ICON[selected.status as PurchaseStatus]} {selected.status}
                </span>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">總金額</p>
                <p className="font-bold text-amber-600 mt-0.5">
                  NT$ {selected.total_amount.toLocaleString()}
                </p>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">建立日期</p>
                <p className="font-medium text-steel-800 mt-0.5">
                  {new Date(selected.created_at).toLocaleDateString('zh-TW')}
                </p>
              </div>
              {selected.notes && (
                <div className="bg-steel-50 rounded-lg p-3 col-span-2">
                  <p className="text-xs text-steel-400">備註</p>
                  <p className="font-medium text-steel-800 mt-0.5">{selected.notes}</p>
                </div>
              )}
            </div>

            {/* 採購明細 */}
            <div className="border-t border-steel-100 pt-4 mb-5">
              <h3 className="font-semibold text-steel-800 text-sm mb-3">採購明細</h3>
              {detailLoading ? (
                <div className="flex justify-center py-4">
                  <span className="spinner text-steel-400" />
                </div>
              ) : !selected.items || selected.items.length === 0 ? (
                <p className="text-steel-400 text-sm text-center py-4">無明細資料</p>
              ) : (
                <div className="space-y-2">
                  {selected.items.map(item => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between bg-steel-50 rounded-lg px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-steel-800">
                          {item.product_name || item.product_id.slice(0, 8)}
                        </p>
                        <p className="text-steel-500 mt-0.5">
                          {item.qty} × NT$ {item.unit_price.toLocaleString()}
                        </p>
                      </div>
                      <p className="font-semibold text-steel-800">
                        NT$ {(item.qty * item.unit_price).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 狀態推進 */}
            <div className="border-t border-steel-100 pt-4">
              <p className="text-xs text-steel-500 mb-2">更新狀態</p>
              {selected.status === '已收貨' ? (
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                  <p className="text-green-700 text-sm font-medium">✅ 已完成收貨</p>
                  <p className="text-green-600 text-xs mt-1">庫存已自動更新</p>
                </div>
              ) : (
                <div className="flex gap-2 flex-wrap">
                  {STATUS_FLOW.map(s => (
                    <button
                      key={s}
                      onClick={() => handleStatusChange(selected.id, s)}
                      disabled={selected.status === s}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        selected.status === s
                          ? `${STATUS_COLOR[s]} opacity-100 cursor-default`
                          : 'bg-steel-100 text-steel-600 hover:bg-steel-200'
                      }`}
                    >
                      {STATUS_ICON[s]} {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selected.status !== '已收貨' && (
              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-amber-700 text-xs">
                  💡 狀態推進至「已收貨」時，系統將自動將採購數量加入各品項庫存，並記錄庫存異動。
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 新增採購單 Modal ── */}
      {showAddModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4 overflow-y-auto"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">新增採購單</h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-steel-400 hover:text-steel-600 text-xl"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {/* 工廠選擇 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  供應工廠（選填）
                </label>
                <select
                  value={poForm.factory_id}
                  onChange={e => setPoForm(f => ({ ...f, factory_id: e.target.value }))}
                  className="input-field w-full"
                >
                  <option value="">— 不指定工廠 —</option>
                  {factories.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 備註 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">備註</label>
                <input
                  type="text"
                  value={poForm.notes}
                  onChange={e => setPoForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="選填，例：急單、需附檢驗報告"
                  className="input-field w-full"
                />
              </div>

              {/* 採購明細 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-steel-600">採購明細</label>
                  <button
                    onClick={addItem}
                    disabled={products.length === 0}
                    className="text-xs text-amber-600 hover:text-amber-800 font-medium disabled:opacity-40"
                  >
                    + 新增品項
                  </button>
                </div>

                {items.length === 0 ? (
                  <div className="border-2 border-dashed border-steel-200 rounded-xl p-4 text-center text-steel-400 text-xs">
                    {products.length === 0
                      ? '請先至「品項主檔」新增品項'
                      : '點擊「新增品項」加入採購明細'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((item, idx) => (
                      <div key={idx} className="bg-steel-50 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <select
                            value={item.product_id}
                            onChange={e => updateItem(idx, 'product_id', e.target.value)}
                            className="input-field flex-1 text-sm"
                          >
                            {products.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => removeItem(idx)}
                            className="ml-2 text-red-400 hover:text-red-600 text-lg leading-none"
                          >
                            ×
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-xs text-steel-500">採購數量</label>
                            <input
                              type="number"
                              min="1"
                              value={item.qty}
                              onChange={e => updateItem(idx, 'qty', Number(e.target.value))}
                              className="input-field w-full text-sm"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-steel-500">採購單價（NT$）</label>
                            <input
                              type="number"
                              min="0"
                              value={item.unit_price}
                              onChange={e =>
                                updateItem(idx, 'unit_price', Number(e.target.value))
                              }
                              className="input-field w-full text-sm"
                            />
                          </div>
                        </div>
                        <p className="text-xs text-right text-steel-600 font-medium">
                          小計：NT$ {(item.qty * item.unit_price).toLocaleString()}
                        </p>
                      </div>
                    ))}
                    <div className="text-right text-sm font-bold text-steel-900 pr-1 pt-1">
                      合計：NT$ {poTotal.toLocaleString()}
                    </div>
                  </div>
                )}
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-600 text-sm hover:bg-steel-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleCreate}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '建立中…' : '建立採購單'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
