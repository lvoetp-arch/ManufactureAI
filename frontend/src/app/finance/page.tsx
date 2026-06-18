'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/useAuth'
import { financeAPI, orderAPI, purchaseAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type {
  Receivable,
  ReceivableCreate,
  ReceivableStatus,
  Payable,
  PayableCreate,
  PayableStatus,
  FinanceSummary,
  SalesOrder,
  PurchaseOrder,
} from '@/types'

// ── 狀態設定 ────────────────────────────────────────────────────────────────

const REC_STATUS_COLOR: Record<ReceivableStatus, string> = {
  未收: 'bg-yellow-100 text-yellow-700',
  已收: 'bg-green-100 text-green-700',
  逾期: 'bg-red-100 text-red-700',
}
const PAY_STATUS_COLOR: Record<PayableStatus, string> = {
  未付: 'bg-yellow-100 text-yellow-700',
  已付: 'bg-green-100 text-green-700',
  逾期: 'bg-red-100 text-red-700',
}
const REC_STATUS_ICON: Record<ReceivableStatus, string> = { 未收: '🟡', 已收: '✅', 逾期: '🔴' }
const PAY_STATUS_ICON: Record<PayableStatus, string> = { 未付: '🟡', 已付: '✅', 逾期: '🔴' }

function isOverdue(due_date?: string): boolean {
  if (!due_date) return false
  return due_date < new Date().toISOString().slice(0, 10)
}

// ── 主頁面 ───────────────────────────────────────────────────────────────────

export default function FinancePage() {
  const { user, loading } = useAuth()

  const [tab, setTab] = useState<'receivables' | 'payables'>('receivables')

  // 資料
  const [receivables, setReceivables] = useState<Receivable[]>([])
  const [payables, setPayables] = useState<Payable[]>([])
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [dataLoading, setDataLoading] = useState(true)
  const [error, setError] = useState('')

  // 參照用（新增帳款時可選）
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([])

  // Modal 狀態
  const [showRecModal, setShowRecModal] = useState(false)
  const [showPayModal, setShowPayModal] = useState(false)
  const [recForm, setRecForm] = useState<ReceivableCreate>({ amount: 0 })
  const [payForm, setPayForm] = useState<PayableCreate>({ amount: 0 })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // 載入資料
  useEffect(() => {
    if (!user) return
    Promise.all([
      financeAPI.listReceivables(),
      financeAPI.listPayables(),
      financeAPI.getSummary(),
      orderAPI.list(),
      purchaseAPI.list(),
    ])
      .then(([recs, pays, sum, ords, pos]) => {
        setReceivables(recs)
        setPayables(pays)
        setSummary(sum)
        setOrders(ords)
        setPurchases(pos)
      })
      .catch(() => setError('無法載入財務資料'))
      .finally(() => setDataLoading(false))
  }, [user])

  // 刷新 summary
  async function refreshSummary() {
    try {
      const sum = await financeAPI.getSummary()
      setSummary(sum)
    } catch {}
  }

  // ── 應收帳款狀態更新 ───────────────────────────────────────────────────────
  async function handleRecStatus(id: string, status: string) {
    try {
      const updated = await financeAPI.updateReceivableStatus(id, status)
      setReceivables(prev => prev.map(r => (r.id === id ? updated : r)))
      await refreshSummary()
    } catch {
      alert('更新失敗')
    }
  }

  // ── 應付帳款狀態更新 ───────────────────────────────────────────────────────
  async function handlePayStatus(id: string, status: string) {
    try {
      const updated = await financeAPI.updatePayableStatus(id, status)
      setPayables(prev => prev.map(p => (p.id === id ? updated : p)))
      await refreshSummary()
    } catch {
      alert('更新失敗')
    }
  }

  // ── 新增應收帳款 ───────────────────────────────────────────────────────────
  async function handleCreateReceivable() {
    setFormError('')
    if (!recForm.amount || recForm.amount <= 0) {
      setFormError('金額必須大於 0')
      return
    }
    setSubmitting(true)
    try {
      const created = await financeAPI.createReceivable(recForm)
      setReceivables(prev => [created, ...prev])
      setShowRecModal(false)
      setRecForm({ amount: 0 })
      await refreshSummary()
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '新增失敗')
    } finally {
      setSubmitting(false)
    }
  }

  // ── 新增應付帳款 ───────────────────────────────────────────────────────────
  async function handleCreatePayable() {
    setFormError('')
    if (!payForm.amount || payForm.amount <= 0) {
      setFormError('金額必須大於 0')
      return
    }
    setSubmitting(true)
    try {
      const created = await financeAPI.createPayable(payForm)
      setPayables(prev => [created, ...prev])
      setShowPayModal(false)
      setPayForm({ amount: 0 })
      await refreshSummary()
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '新增失敗')
    } finally {
      setSubmitting(false)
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
            <h1 className="text-2xl font-bold text-steel-900">財務管理</h1>
            <p className="text-steel-500 text-sm mt-1">應收應付帳款與現金流追蹤</p>
          </div>
        </div>

        {/* ── 現金流摘要卡片 ── */}
        {!dataLoading && summary && (
          <div className="mb-8">
            {/* 逾期警示 */}
            {(summary.overdue_receivable_count > 0 || summary.overdue_payable_count > 0) && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-start gap-3">
                <span className="text-xl">🚨</span>
                <div>
                  <p className="font-semibold text-red-700 text-sm">逾期帳款警示</p>
                  <p className="text-red-600 text-xs mt-0.5">
                    {summary.overdue_receivable_count > 0 &&
                      `應收逾期 ${summary.overdue_receivable_count} 筆（NT$ ${summary.overdue_receivable_amount.toLocaleString()}）`}
                    {summary.overdue_receivable_count > 0 && summary.overdue_payable_count > 0 && '　'}
                    {summary.overdue_payable_count > 0 &&
                      `應付逾期 ${summary.overdue_payable_count} 筆（NT$ ${summary.overdue_payable_amount.toLocaleString()}）`}
                  </p>
                </div>
              </div>
            )}

            {/* 主要數字卡片 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div className="card p-5">
                <p className="text-xs text-steel-500 mb-1">待收總額</p>
                <p className="text-xl font-bold text-steel-900">
                  NT$ {summary.receivable_total.toLocaleString()}
                </p>
              </div>
              <div className="card p-5">
                <p className="text-xs text-steel-500 mb-1">待付總額</p>
                <p className="text-xl font-bold text-steel-900">
                  NT$ {summary.payable_total.toLocaleString()}
                </p>
              </div>
              <div
                className={`card p-5 ${
                  summary.net_cashflow >= 0
                    ? 'border-l-4 border-green-400'
                    : 'border-l-4 border-red-400'
                }`}
              >
                <p className="text-xs text-steel-500 mb-1">淨現金流</p>
                <p
                  className={`text-xl font-bold ${
                    summary.net_cashflow >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {summary.net_cashflow >= 0 ? '+' : ''}NT${' '}
                  {summary.net_cashflow.toLocaleString()}
                </p>
              </div>
              <div className="card p-5 bg-gradient-to-br from-amber-50 to-white">
                <p className="text-xs text-amber-700 mb-1">未來 30 天淨流入</p>
                <p
                  className={`text-xl font-bold ${
                    summary.next30_income - summary.next30_expense >= 0
                      ? 'text-amber-700'
                      : 'text-red-600'
                  }`}
                >
                  {(summary.next30_income - summary.next30_expense) >= 0 ? '+' : ''}NT${' '}
                  {(summary.next30_income - summary.next30_expense).toLocaleString()}
                </p>
                <p className="text-xs text-steel-400 mt-1">
                  收 {summary.next30_income.toLocaleString()} / 付{' '}
                  {summary.next30_expense.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}

        {error && <div className="error-banner mb-4">{error}</div>}

        {/* ── Tab 切換 ── */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex bg-steel-100 rounded-xl p-1 gap-1">
            <button
              onClick={() => setTab('receivables')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === 'receivables'
                  ? 'bg-white text-steel-900 shadow-sm'
                  : 'text-steel-500 hover:text-steel-700'
              }`}
            >
              💰 應收帳款
              {receivables.filter(r => r.status === '未收').length > 0 && (
                <span className="ml-1.5 bg-amber-400 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {receivables.filter(r => r.status === '未收').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setTab('payables')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === 'payables'
                  ? 'bg-white text-steel-900 shadow-sm'
                  : 'text-steel-500 hover:text-steel-700'
              }`}
            >
              💸 應付帳款
              {payables.filter(p => p.status === '未付').length > 0 && (
                <span className="ml-1.5 bg-blue-400 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {payables.filter(p => p.status === '未付').length}
                </span>
              )}
            </button>
          </div>

          {tab === 'receivables' ? (
            <button
              onClick={() => { setRecForm({ amount: 0 }); setFormError(''); setShowRecModal(true) }}
              className="btn-accent px-4 py-2 text-sm"
            >
              + 新增應收
            </button>
          ) : (
            <button
              onClick={() => { setPayForm({ amount: 0 }); setFormError(''); setShowPayModal(true) }}
              className="btn-accent px-4 py-2 text-sm"
            >
              + 新增應付
            </button>
          )}
        </div>

        {/* ── 應收帳款列表 ── */}
        {tab === 'receivables' && (
          <>
            {dataLoading ? (
              <div className="flex justify-center py-16">
                <span className="spinner text-steel-400" />
              </div>
            ) : receivables.length === 0 ? (
              <div className="card p-12 text-center text-steel-400">
                <p className="text-4xl mb-3">💰</p>
                <p className="font-medium text-steel-600">尚無應收帳款記錄</p>
                <p className="text-sm mt-1">點擊右上角「新增應收」建立第一筆</p>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-steel-50 border-b border-steel-100">
                    <tr>
                      {['客戶', '金額', '到期日', '狀態', '備註', ''].map(h => (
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
                    {receivables.map(rec => {
                      const overdue = rec.status === '未收' && isOverdue(rec.due_date)
                      return (
                        <tr
                          key={rec.id}
                          className={`transition-colors ${overdue ? 'bg-red-50' : 'hover:bg-amber-50'}`}
                        >
                          <td className="px-5 py-4 font-medium text-steel-900">
                            {rec.customer_name || <span className="text-steel-400">—</span>}
                          </td>
                          <td className="px-5 py-4 font-semibold text-steel-900">
                            NT$ {rec.amount.toLocaleString()}
                          </td>
                          <td className="px-5 py-4">
                            {rec.due_date ? (
                              <span className={overdue ? 'text-red-600 font-semibold' : 'text-steel-700'}>
                                {rec.due_date}
                                {overdue && ' ⚠️'}
                              </span>
                            ) : (
                              <span className="text-steel-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                                REC_STATUS_COLOR[rec.status as ReceivableStatus]
                              }`}
                            >
                              {REC_STATUS_ICON[rec.status as ReceivableStatus]} {rec.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-steel-500 text-xs max-w-[120px] truncate">
                            {rec.notes || '—'}
                          </td>
                          <td className="px-5 py-4 text-right">
                            {rec.status === '未收' && (
                              <div className="flex gap-2 justify-end">
                                <button
                                  onClick={() => handleRecStatus(rec.id, '已收')}
                                  className="text-xs text-green-600 hover:text-green-800 font-medium"
                                >
                                  ✓ 已收
                                </button>
                                <button
                                  onClick={() => handleRecStatus(rec.id, '逾期')}
                                  className="text-xs text-red-500 hover:text-red-700 font-medium"
                                >
                                  ! 逾期
                                </button>
                              </div>
                            )}
                            {rec.status === '逾期' && (
                              <button
                                onClick={() => handleRecStatus(rec.id, '已收')}
                                className="text-xs text-green-600 hover:text-green-800 font-medium"
                              >
                                ✓ 已收
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ── 應付帳款列表 ── */}
        {tab === 'payables' && (
          <>
            {dataLoading ? (
              <div className="flex justify-center py-16">
                <span className="spinner text-steel-400" />
              </div>
            ) : payables.length === 0 ? (
              <div className="card p-12 text-center text-steel-400">
                <p className="text-4xl mb-3">💸</p>
                <p className="font-medium text-steel-600">尚無應付帳款記錄</p>
                <p className="text-sm mt-1">點擊右上角「新增應付」建立第一筆</p>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-steel-50 border-b border-steel-100">
                    <tr>
                      {['工廠', '金額', '到期日', '狀態', '備註', ''].map(h => (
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
                    {payables.map(pay => {
                      const overdue = pay.status === '未付' && isOverdue(pay.due_date)
                      return (
                        <tr
                          key={pay.id}
                          className={`transition-colors ${overdue ? 'bg-red-50' : 'hover:bg-amber-50'}`}
                        >
                          <td className="px-5 py-4 font-medium text-steel-900">
                            {pay.factory_name || <span className="text-steel-400">—</span>}
                          </td>
                          <td className="px-5 py-4 font-semibold text-steel-900">
                            NT$ {pay.amount.toLocaleString()}
                          </td>
                          <td className="px-5 py-4">
                            {pay.due_date ? (
                              <span className={overdue ? 'text-red-600 font-semibold' : 'text-steel-700'}>
                                {pay.due_date}
                                {overdue && ' ⚠️'}
                              </span>
                            ) : (
                              <span className="text-steel-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                                PAY_STATUS_COLOR[pay.status as PayableStatus]
                              }`}
                            >
                              {PAY_STATUS_ICON[pay.status as PayableStatus]} {pay.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-steel-500 text-xs max-w-[120px] truncate">
                            {pay.notes || '—'}
                          </td>
                          <td className="px-5 py-4 text-right">
                            {pay.status === '未付' && (
                              <div className="flex gap-2 justify-end">
                                <button
                                  onClick={() => handlePayStatus(pay.id, '已付')}
                                  className="text-xs text-green-600 hover:text-green-800 font-medium"
                                >
                                  ✓ 已付
                                </button>
                                <button
                                  onClick={() => handlePayStatus(pay.id, '逾期')}
                                  className="text-xs text-red-500 hover:text-red-700 font-medium"
                                >
                                  ! 逾期
                                </button>
                              </div>
                            )}
                            {pay.status === '逾期' && (
                              <button
                                onClick={() => handlePayStatus(pay.id, '已付')}
                                className="text-xs text-green-600 hover:text-green-800 font-medium"
                              >
                                ✓ 已付
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── 新增應收帳款 Modal ── */}
      {showRecModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4"
          onClick={() => setShowRecModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">新增應收帳款</h2>
              <button
                onClick={() => setShowRecModal(false)}
                className="text-steel-400 hover:text-steel-600 text-xl"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  關聯銷售訂單（選填）
                </label>
                <select
                  value={recForm.order_id || ''}
                  onChange={e => setRecForm(f => ({ ...f, order_id: e.target.value || undefined }))}
                  className="input-field w-full"
                >
                  <option value="">— 不關聯訂單 —</option>
                  {orders.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.customer_name || '未知客戶'} — NT$ {o.total_amount.toLocaleString()} ({o.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  金額（NT$）<span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={recForm.amount || ''}
                  onChange={e => setRecForm(f => ({ ...f, amount: Number(e.target.value) }))}
                  placeholder="例：50000"
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  到期日（選填）
                </label>
                <input
                  type="date"
                  value={recForm.due_date || ''}
                  onChange={e => setRecForm(f => ({ ...f, due_date: e.target.value || undefined }))}
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">備註</label>
                <input
                  type="text"
                  value={recForm.notes || ''}
                  onChange={e => setRecForm(f => ({ ...f, notes: e.target.value || undefined }))}
                  placeholder="選填，例：含稅"
                  className="input-field w-full"
                />
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowRecModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-600 text-sm hover:bg-steel-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleCreateReceivable}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '建立中…' : '建立'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 新增應付帳款 Modal ── */}
      {showPayModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4"
          onClick={() => setShowPayModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">新增應付帳款</h2>
              <button
                onClick={() => setShowPayModal(false)}
                className="text-steel-400 hover:text-steel-600 text-xl"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  關聯採購單（選填）
                </label>
                <select
                  value={payForm.purchase_id || ''}
                  onChange={e => setPayForm(f => ({ ...f, purchase_id: e.target.value || undefined }))}
                  className="input-field w-full"
                >
                  <option value="">— 不關聯採購單 —</option>
                  {purchases.map(po => (
                    <option key={po.id} value={po.id}>
                      {po.factory_name || '未知工廠'} — NT$ {po.total_amount.toLocaleString()} ({po.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  金額（NT$）<span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={payForm.amount || ''}
                  onChange={e => setPayForm(f => ({ ...f, amount: Number(e.target.value) }))}
                  placeholder="例：30000"
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  到期日（選填）
                </label>
                <input
                  type="date"
                  value={payForm.due_date || ''}
                  onChange={e => setPayForm(f => ({ ...f, due_date: e.target.value || undefined }))}
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">備註</label>
                <input
                  type="text"
                  value={payForm.notes || ''}
                  onChange={e => setPayForm(f => ({ ...f, notes: e.target.value || undefined }))}
                  placeholder="選填，例：月結 60 天"
                  className="input-field w-full"
                />
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowPayModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-600 text-sm hover:bg-steel-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleCreatePayable}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '建立中…' : '建立'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
