'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/useAuth'
import { orderAPI, customerAPI, productAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type {
  SalesOrder,
  SalesOrderCreate,
  SalesOrderItemCreate,
  Customer,
  Product,
  OrderStatus,
} from '@/types'

const STATUS_FLOW: OrderStatus[] = ['草稿', '確認', '出貨', '完成']

const STATUS_COLOR: Record<OrderStatus, string> = {
  草稿: 'bg-steel-100 text-steel-600',
  確認: 'bg-blue-100 text-blue-700',
  出貨: 'bg-amber-100 text-amber-700',
  完成: 'bg-green-100 text-green-700',
}

export default function OrdersPage() {
  const { user, loading } = useAuth()
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')

  // 詳情面板
  const [selected, setSelected] = useState<SalesOrder | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // 新增 Modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [orderForm, setOrderForm] = useState<{
    customer_id: string
    notes: string
  }>({ customer_id: '', notes: '' })
  const [items, setItems] = useState<(SalesOrderItemCreate & { product_name: string })[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!user) return
    orderAPI
      .list()
      .then(setOrders)
      .catch(() => setError('無法載入訂單清單'))
      .finally(() => setListLoading(false))
  }, [user])

  async function openAddModal() {
    setOrderForm({ customer_id: '', notes: '' })
    setItems([])
    setFormError('')
    // 載入客戶 & 品項
    const [c, p] = await Promise.all([customerAPI.list(), productAPI.list()])
    setCustomers(c)
    setProducts(p)
    setShowAddModal(true)
  }

  function addItem() {
    if (products.length === 0) return
    const first = products[0]
    setItems(prev => [...prev, {
      product_id: first.id,
      product_name: first.name,
      qty: 1,
      unit_price: first.price ?? 0,
    }])
  }

  function updateItem(index: number, field: string, value: string | number) {
    setItems(prev => prev.map((item, i) => {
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
    }))
  }

  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const orderTotal = items.reduce((sum, i) => sum + i.qty * i.unit_price, 0)

  async function handleCreate() {
    setFormError('')
    if (items.length === 0) {
      setFormError('請至少新增一個品項')
      return
    }
    setSubmitting(true)
    try {
      const payload: SalesOrderCreate = {
        customer_id: orderForm.customer_id || undefined,
        notes: orderForm.notes || undefined,
        items: items.map(({ product_id, qty, unit_price }) => ({ product_id, qty, unit_price })),
      }
      const created = await orderAPI.create(payload)
      setOrders(prev => [created, ...prev])
      setShowAddModal(false)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '建立失敗，請稍後再試')
    } finally {
      setSubmitting(false)
    }
  }

  async function openDetail(order: SalesOrder) {
    setSelected(order)
    setDetailLoading(true)
    try {
      const full = await orderAPI.get(order.id)
      setSelected(full)
    } catch {
      // 保留列表資料
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleStatusChange(orderId: string, newStatus: string) {
    try {
      const updated = await orderAPI.updateStatus(orderId, newStatus)
      setOrders(prev => prev.map(o => o.id === updated.id ? { ...o, status: updated.status } : o))
      if (selected?.id === orderId) setSelected(prev => prev ? { ...prev, status: updated.status } : prev)
    } catch {
      alert('更新狀態失敗')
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

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-steel-900">銷售訂單</h1>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="font-semibold text-steel-700">{orders.length}</span> 筆訂單
            </p>
          </div>
          <button onClick={openAddModal} className="btn-accent px-4 py-2 text-sm">
            + 新增訂單
          </button>
        </div>

        {error && <div className="error-banner mb-4">{error}</div>}

        {/* Table */}
        {listLoading ? (
          <div className="flex justify-center py-16">
            <span className="spinner text-steel-400" />
          </div>
        ) : orders.length === 0 ? (
          <div className="card p-12 text-center text-steel-400">
            <p className="text-4xl mb-3">🧾</p>
            <p className="font-medium text-steel-600">尚無訂單</p>
            <p className="text-sm mt-1">點擊右上角「新增訂單」開始建立</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-steel-50 border-b border-steel-100">
                <tr>
                  {['訂單編號', '客戶', '狀態', '總金額', '建立日期', ''].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-steel-50">
                {orders.map(o => (
                  <tr
                    key={o.id}
                    className="hover:bg-amber-50 transition-colors cursor-pointer"
                    onClick={() => openDetail(o)}
                  >
                    <td className="px-5 py-4 font-mono text-xs text-steel-500">
                      #{o.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-5 py-4 font-medium text-steel-900">
                      {o.customer_name || <span className="text-steel-400">—</span>}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLOR[o.status as OrderStatus]}`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-medium text-steel-800">
                      NT$ {o.total_amount.toLocaleString()}
                    </td>
                    <td className="px-5 py-4 text-steel-500">
                      {new Date(o.created_at).toLocaleDateString('zh-TW')}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {/* 快速狀態推進 */}
                      {(() => {
                        const idx = STATUS_FLOW.indexOf(o.status as OrderStatus)
                        const next = STATUS_FLOW[idx + 1]
                        return next ? (
                          <button
                            onClick={e => { e.stopPropagation(); handleStatusChange(o.id, next) }}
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

      {/* ── 訂單詳情側邊面板 ── */}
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
                <p className="text-xs text-steel-400 font-mono">#{selected.id.slice(0, 8).toUpperCase()}</p>
                <h2 className="font-bold text-steel-900 text-lg mt-0.5">訂單詳情</h2>
              </div>
              <button onClick={() => setSelected(null)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            {/* 基本資訊 */}
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">客戶</p>
                <p className="font-medium text-steel-800 mt-0.5">{selected.customer_name || '—'}</p>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">狀態</p>
                <span className={`inline-flex mt-0.5 px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLOR[selected.status as OrderStatus]}`}>
                  {selected.status}
                </span>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">總金額</p>
                <p className="font-bold text-amber-600 mt-0.5">NT$ {selected.total_amount.toLocaleString()}</p>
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

            {/* 明細 */}
            <div className="border-t border-steel-100 pt-4 mb-5">
              <h3 className="font-semibold text-steel-800 text-sm mb-3">訂單明細</h3>
              {detailLoading ? (
                <div className="flex justify-center py-4">
                  <span className="spinner text-steel-400" />
                </div>
              ) : !selected.items || selected.items.length === 0 ? (
                <p className="text-steel-400 text-sm text-center py-4">無明細資料</p>
              ) : (
                <div className="space-y-2">
                  {selected.items.map(item => (
                    <div key={item.id} className="flex items-center justify-between bg-steel-50 rounded-lg px-3 py-2.5 text-xs">
                      <div>
                        <p className="font-medium text-steel-800">{item.product_name || item.product_id.slice(0, 8)}</p>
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

            {/* 狀態推進按鈕 */}
            <div className="border-t border-steel-100 pt-4">
              <p className="text-xs text-steel-500 mb-2">更新狀態</p>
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
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 新增訂單 Modal ── */}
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
              <h2 className="font-bold text-steel-900 text-lg">新增銷售訂單</h2>
              <button onClick={() => setShowAddModal(false)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            <div className="space-y-4">
              {/* 客戶 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">客戶（選填）</label>
                <select
                  value={orderForm.customer_id}
                  onChange={e => setOrderForm(f => ({ ...f, customer_id: e.target.value }))}
                  className="input-field w-full"
                >
                  <option value="">— 不指定客戶 —</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              {/* 備註 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">備註</label>
                <input
                  type="text"
                  value={orderForm.notes}
                  onChange={e => setOrderForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="選填"
                  className="input-field w-full"
                />
              </div>

              {/* 明細 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-steel-600">訂單明細</label>
                  <button onClick={addItem} className="text-xs text-amber-600 hover:text-amber-800 font-medium">
                    + 新增品項
                  </button>
                </div>

                {items.length === 0 ? (
                  <div className="border-2 border-dashed border-steel-200 rounded-xl p-4 text-center text-steel-400 text-xs">
                    點擊「新增品項」加入訂單明細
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
                            {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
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
                            <label className="text-xs text-steel-500">數量</label>
                            <input
                              type="number"
                              min="1"
                              value={item.qty}
                              onChange={e => updateItem(idx, 'qty', Number(e.target.value))}
                              className="input-field w-full text-sm"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-steel-500">單價（NT$）</label>
                            <input
                              type="number"
                              min="0"
                              value={item.unit_price}
                              onChange={e => updateItem(idx, 'unit_price', Number(e.target.value))}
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
                      合計：NT$ {orderTotal.toLocaleString()}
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
                  {submitting ? '建立中…' : '建立訂單'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
