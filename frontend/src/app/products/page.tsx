'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/useAuth'
import { productAPI, optionsAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { Product, ProductCreate, ProductUpdate } from '@/types'

const UNITS = ['件', '組', '套', 'kg', 'm', '片', '箱', '包']
const CUSTOM_VALUE = '__custom__'

const EMPTY_FORM: ProductCreate = {
  name: '',
  material: '',
  unit: '件',
  price: undefined,
  stock_qty: 0,
}

export default function ProductsPage() {
  const { user, loading } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')

  // 材質清單（從 API 抓）
  const [materials, setMaterials] = useState<string[]>([])
  const [materialSelect, setMaterialSelect] = useState('')   // 下拉值
  const [customMaterial, setCustomMaterial] = useState('')   // 自訂輸入值

  // Modal 狀態
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null)
  const [editTarget, setEditTarget] = useState<Product | null>(null)
  const [form, setForm] = useState<ProductCreate>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // 載入品項 + 材質清單
  useEffect(() => {
    if (!user) return
    productAPI
      .list()
      .then(setProducts)
      .catch(() => setError('無法載入品項清單'))
      .finally(() => setListLoading(false))

    optionsAPI.getMaterials().then(opts => {
      setMaterials(opts.materials.map(m => m.name))
    }).catch(() => {
      // 抓失敗就用空清單，仍可手動輸入
    })
  }, [user])

  // 同步 materialSelect / customMaterial → form.material
  useEffect(() => {
    if (materialSelect === CUSTOM_VALUE) {
      setForm(f => ({ ...f, material: customMaterial }))
    } else {
      setForm(f => ({ ...f, material: materialSelect }))
    }
  }, [materialSelect, customMaterial])

  function openAdd() {
    setForm(EMPTY_FORM)
    setMaterialSelect('')
    setCustomMaterial('')
    setFormError('')
    setEditTarget(null)
    setModalMode('add')
  }

  function openEdit(p: Product) {
    const mat = p.material ?? ''
    const isPreset = materials.includes(mat)
    setMaterialSelect(isPreset ? mat : (mat ? CUSTOM_VALUE : ''))
    setCustomMaterial(isPreset ? '' : mat)
    setForm({
      name: p.name,
      material: mat,
      unit: p.unit ?? '件',
      price: p.price ?? undefined,
      stock_qty: p.stock_qty,
    })
    setFormError('')
    setEditTarget(p)
    setModalMode('edit')
  }

  function closeModal() {
    setModalMode(null)
    setEditTarget(null)
  }

  async function handleSubmit() {
    setFormError('')
    if (!form.name.trim()) {
      setFormError('請填寫品項名稱')
      return
    }
    // 若選「自訂」但沒填內容
    if (materialSelect === CUSTOM_VALUE && !customMaterial.trim()) {
      setFormError('請填寫自訂材質')
      return
    }
    setSubmitting(true)
    try {
      const finalMaterial = materialSelect === CUSTOM_VALUE
        ? customMaterial.trim()
        : materialSelect || undefined

      if (modalMode === 'add') {
        const created = await productAPI.create({
          name: form.name.trim(),
          material: finalMaterial,
          unit: form.unit || '件',
          price: form.price ?? undefined,
          stock_qty: form.stock_qty ?? 0,
        })
        setProducts(prev => [created, ...prev])
      } else if (modalMode === 'edit' && editTarget) {
        const update: ProductUpdate = {
          name: form.name.trim(),
          material: finalMaterial,
          unit: form.unit || '件',
          price: form.price ?? undefined,
          stock_qty: form.stock_qty ?? 0,
        }
        const updated = await productAPI.update(editTarget.id, update)
        setProducts(prev => prev.map(p => p.id === updated.id ? updated : p))
      }
      closeModal()
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '儲存失敗，請稍後再試')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('確定要刪除此品項？此操作無法復原。')) return
    try {
      await productAPI.delete(id)
      setProducts(prev => prev.filter(p => p.id !== id))
    } catch {
      alert('刪除失敗，請稍後再試')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    )
  }

  const totalStockValue = products.reduce((sum, p) => sum + (p.price ?? 0) * p.stock_qty, 0)

  return (
    <div className="min-h-screen bg-steel-50">
      <TopNav user={user} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-steel-900">品項主檔</h1>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="font-semibold text-steel-700">{products.length}</span> 項 ·
              庫存總值 <span className="font-semibold text-amber-600">
                NT$ {totalStockValue.toLocaleString()}
              </span>
            </p>
          </div>
          <button onClick={openAdd} className="btn-accent px-4 py-2 text-sm">
            + 新增品項
          </button>
        </div>

        {error && <div className="error-banner mb-4">{error}</div>}

        {/* Table */}
        {listLoading ? (
          <div className="flex justify-center py-16">
            <span className="spinner text-steel-400" />
          </div>
        ) : products.length === 0 ? (
          <div className="card p-12 text-center text-steel-400">
            <p className="text-4xl mb-3">📦</p>
            <p className="font-medium text-steel-600">尚無品項資料</p>
            <p className="text-sm mt-1">點擊右上角「新增品項」開始建立</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-steel-50 border-b border-steel-100">
                <tr>
                  {['品項名稱', '材質', '單位', '單價', '庫存', '庫存值', ''].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-steel-50">
                {products.map(p => (
                  <tr key={p.id} className="hover:bg-amber-50 transition-colors">
                    <td className="px-5 py-4 font-medium text-steel-900">{p.name}</td>
                    <td className="px-5 py-4 text-steel-600">{p.material || '—'}</td>
                    <td className="px-5 py-4 text-steel-600">{p.unit || '件'}</td>
                    <td className="px-5 py-4 text-steel-700">
                      {p.price != null ? `NT$ ${p.price.toLocaleString()}` : '—'}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        p.stock_qty === 0
                          ? 'bg-red-100 text-red-700'
                          : p.stock_qty < 10
                          ? 'bg-yellow-100 text-yellow-700'
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {p.stock_qty.toLocaleString()}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-steel-600">
                      {p.price != null
                        ? `NT$ ${(p.price * p.stock_qty).toLocaleString()}`
                        : '—'}
                    </td>
                    <td className="px-5 py-4 text-right space-x-3">
                      <button
                        onClick={() => openEdit(p)}
                        className="text-xs text-amber-600 hover:text-amber-800 transition-colors font-medium"
                      >
                        編輯
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        className="text-xs text-red-400 hover:text-red-600 transition-colors"
                      >
                        刪除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* ── 新增 / 編輯 Modal ── */}
      {modalMode && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4"
          onClick={closeModal}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">
                {modalMode === 'add' ? '新增品項' : '編輯品項'}
              </h2>
              <button onClick={closeModal} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            <div className="space-y-4">
              {/* 品項名稱 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  品項名稱 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="例：精密軸承座"
                  className="input-field w-full"
                />
              </div>

              {/* 材質 — 下拉 + 自訂 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">材質</label>
                <select
                  value={materialSelect}
                  onChange={e => setMaterialSelect(e.target.value)}
                  className="input-field w-full"
                >
                  <option value="">— 不指定 —</option>
                  {materials.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  <option value={CUSTOM_VALUE}>✏️ 自訂材質…</option>
                </select>
                {materialSelect === CUSTOM_VALUE && (
                  <input
                    type="text"
                    value={customMaterial}
                    onChange={e => setCustomMaterial(e.target.value)}
                    placeholder="輸入材質名稱，例：Ti-6Al-4V"
                    className="input-field w-full mt-2"
                    autoFocus
                  />
                )}
              </div>

              {/* 單位 + 單價 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-steel-600 mb-1.5">單位</label>
                  <select
                    value={form.unit}
                    onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                    className="input-field w-full"
                  >
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-steel-600 mb-1.5">單價（NT$）</label>
                  <input
                    type="number"
                    min="0"
                    value={form.price ?? ''}
                    onChange={e => setForm(f => ({ ...f, price: e.target.value ? Number(e.target.value) : undefined }))}
                    placeholder="0"
                    className="input-field w-full"
                  />
                </div>
              </div>

              {/* 庫存數量 */}
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">庫存數量</label>
                <input
                  type="number"
                  min="0"
                  value={form.stock_qty ?? 0}
                  onChange={e => setForm(f => ({ ...f, stock_qty: Number(e.target.value) }))}
                  className="input-field w-full"
                />
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={closeModal}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-600 text-sm hover:bg-steel-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '儲存中…' : modalMode === 'add' ? '建立品項' : '儲存變更'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
