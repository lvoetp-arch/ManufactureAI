'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/useAuth'
import { customerAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { Customer, CustomerCreate, RFQItem } from '@/types'

const COUNTRIES = [
  '台灣', '中國', '日本', '韓國', '美國', '德國', '荷蘭',
  '法國', '英國', '新加坡', '越南', '泰國', '印度', '其他',
]

const EMPTY_FORM: CustomerCreate = {
  name: '',
  country: '',
  contact_email: '',
  phone: '',
}

const STATUS_COLOR: Record<string, string> = {
  '已報價': 'bg-blue-100 text-blue-800',
  '待處理': 'bg-yellow-100 text-yellow-800',
  '已接受': 'bg-green-100 text-green-800',
  '已拒絕': 'bg-red-100 text-red-800',
}

export default function CustomersPage() {
  const { user, loading } = useAuth()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')

  // 新增 Modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [form, setForm] = useState<CustomerCreate>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // 詳情 Modal
  const [selected, setSelected] = useState<Customer | null>(null)
  const [selectedRFQs, setSelectedRFQs] = useState<RFQItem[]>([])
  const [rfqLoading, setRfqLoading] = useState(false)

  useEffect(() => {
    if (!user) return
    customerAPI
      .list()
      .then(setCustomers)
      .catch(() => setError('無法載入客戶清單'))
      .finally(() => setListLoading(false))
  }, [user])

  async function handleAdd() {
    setFormError('')
    if (!form.name.trim()) {
      setFormError('請填寫公司名稱')
      return
    }
    setSubmitting(true)
    try {
      const created = await customerAPI.create({
        name: form.name.trim(),
        country: form.country || undefined,
        contact_email: form.contact_email || undefined,
        phone: form.phone || undefined,
      })
      setCustomers(prev => [created, ...prev])
      setShowAddModal(false)
      setForm(EMPTY_FORM)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '新增失敗，請稍後再試')
    } finally {
      setSubmitting(false)
    }
  }

  async function openDetail(customer: Customer) {
    setSelected(customer)
    setSelectedRFQs([])
    setRfqLoading(true)
    try {
      const rfqs = await customerAPI.getRFQs(customer.id)
      setSelectedRFQs(rfqs)
    } catch {
      setSelectedRFQs([])
    } finally {
      setRfqLoading(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('確定要刪除此客戶？此操作無法復原。')) return
    try {
      await customerAPI.delete(id)
      setCustomers(prev => prev.filter(c => c.id !== id))
      if (selected?.id === id) setSelected(null)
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

  return (
    <div className="min-h-screen bg-steel-50">
      <TopNav user={user} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-steel-900">客戶管理</h1>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="font-semibold text-steel-700">{customers.length}</span> 位客戶
            </p>
          </div>
          <button
            onClick={() => { setShowAddModal(true); setForm(EMPTY_FORM); setFormError('') }}
            className="btn-accent px-4 py-2 text-sm"
          >
            + 新增客戶
          </button>
        </div>

        {/* Error */}
        {error && <div className="error-banner mb-4">{error}</div>}

        {/* List */}
        {listLoading ? (
          <div className="flex justify-center py-16">
            <span className="spinner text-steel-400" />
          </div>
        ) : customers.length === 0 ? (
          <div className="card p-12 text-center text-steel-400">
            <p className="text-4xl mb-3">🏢</p>
            <p className="font-medium text-steel-600">還沒有客戶資料</p>
            <p className="text-sm mt-1">點擊右上角「新增客戶」開始建立</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-steel-50 border-b border-steel-100">
                <tr>
                  {['公司名稱', '國家/地區', '聯絡 Email', '電話', '建立日期', ''].map((h) => (
                    <th key={h} className="text-left px-6 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-steel-50">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-amber-50 transition-colors cursor-pointer"
                    onClick={() => openDetail(c)}
                  >
                    <td className="px-6 py-4 font-medium text-steel-900">{c.name}</td>
                    <td className="px-6 py-4 text-steel-600">{c.country || '—'}</td>
                    <td className="px-6 py-4 text-steel-600">{c.contact_email || '—'}</td>
                    <td className="px-6 py-4 text-steel-600">{c.phone || '—'}</td>
                    <td className="px-6 py-4 text-steel-500">
                      {new Date(c.created_at).toLocaleDateString('zh-TW')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(c.id) }}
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

      {/* ── 新增客戶 Modal ── */}
      {showAddModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">新增客戶</h2>
              <button onClick={() => setShowAddModal(false)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  公司名稱 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && handleAdd()}
                  placeholder="例：台灣精密零件有限公司"
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">國家/地區</label>
                <select
                  value={form.country}
                  onChange={e => setForm(f => ({ ...f, country: e.target.value }))}
                  className="input-field w-full"
                >
                  <option value="">請選擇</option>
                  {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">聯絡 Email</label>
                <input
                  type="email"
                  value={form.contact_email}
                  onChange={e => setForm(f => ({ ...f, contact_email: e.target.value }))}
                  placeholder="contact@company.com"
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">電話</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="+886-2-1234-5678"
                  className="input-field w-full"
                />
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
                  onClick={handleAdd}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '建立中…' : '建立客戶'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 客戶詳情 Modal ── */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 px-4 py-8 overflow-y-auto"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-steel-900 text-lg">{selected.name}</h2>
              <button onClick={() => setSelected(null)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            {/* 基本資訊 */}
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">國家/地區</p>
                <p className="font-medium text-steel-800 mt-0.5">{selected.country || '—'}</p>
              </div>
              <div className="bg-steel-50 rounded-lg p-3">
                <p className="text-xs text-steel-400">電話</p>
                <p className="font-medium text-steel-800 mt-0.5">{selected.phone || '—'}</p>
              </div>
              {selected.contact_email && (
                <div className="bg-steel-50 rounded-lg p-3 col-span-2">
                  <p className="text-xs text-steel-400">聯絡 Email</p>
                  <p className="font-medium text-steel-800 mt-0.5">{selected.contact_email}</p>
                </div>
              )}
              <div className="bg-steel-50 rounded-lg p-3 col-span-2">
                <p className="text-xs text-steel-400">建立日期</p>
                <p className="font-medium text-steel-800 mt-0.5">
                  {new Date(selected.created_at).toLocaleDateString('zh-TW')}
                </p>
              </div>
            </div>

            {/* 詢價記錄 */}
            <div className="border-t border-steel-100 pt-4">
              <h3 className="font-semibold text-steel-800 text-sm mb-3">
                詢價記錄
                {selectedRFQs.length > 0 && (
                  <span className="ml-2 bg-steel-100 text-steel-600 text-xs px-2 py-0.5 rounded-full">
                    {selectedRFQs.length} 筆
                  </span>
                )}
              </h3>
              {rfqLoading ? (
                <div className="flex items-center justify-center py-4">
                  <span className="spinner text-steel-400" />
                </div>
              ) : selectedRFQs.length === 0 ? (
                <p className="text-steel-400 text-sm text-center py-4">此客戶尚無詢價記錄</p>
              ) : (
                <div className="space-y-2">
                  {selectedRFQs.map((rfq) => (
                    <div key={rfq.id} className="bg-steel-50 rounded-lg p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-steel-800">{rfq.product_name || '未命名零件'}</p>
                        <p className="text-steel-500 mt-0.5">
                          {rfq.material} · {rfq.quantity.toLocaleString()} 件
                          {rfq.unit_price && ` · NT$ ${rfq.unit_price.toLocaleString()}/件`}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                          STATUS_COLOR[rfq.status] ?? 'bg-steel-100 text-steel-600'
                        }`}>
                          {rfq.status}
                        </span>
                        <p className="text-steel-400 mt-1">
                          {new Date(rfq.created_at).toLocaleDateString('zh-TW')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-5">
              <Link
                href="/quote"
                className="flex-1 btn-accent text-center text-sm py-2.5"
                onClick={() => setSelected(null)}
              >
                為此客戶報價
              </Link>
              <button
                onClick={() => handleDelete(selected.id)}
                className="px-4 py-2.5 rounded-xl border border-red-200 text-red-500 text-sm hover:bg-red-50 transition-colors"
              >
                刪除客戶
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
