'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/useAuth'
import { factoryAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { Factory, FactoryCreate } from '@/types'

const PROCESS_OPTIONS = [
  'CNC 車床', 'CNC 銑床', '五軸加工', '放電加工(EDM)',
  '線切割', '鈑金沖壓', '折彎', '雷射切割', '鑄造',
  '鍛造', '粉末冶金', '3D列印', '表面處理', '熱處理',
]

const EMPTY_FORM: FactoryCreate = {
  name: '',
  process_types: [],
  rating: undefined,
  contact: '',
}

const RATING_COLOR = (rating?: number) => {
  if (!rating) return 'text-steel-400'
  if (rating >= 4.5) return 'text-green-600'
  if (rating >= 3.5) return 'text-amber-600'
  return 'text-red-500'
}

function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0)
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          className={`text-2xl transition-colors ${
            star <= (hover || value) ? 'text-amber-400' : 'text-steel-200'
          }`}
        >
          ★
        </button>
      ))}
      {value > 0 && (
        <span className="text-sm text-steel-500 ml-1 self-center">{value}.0 / 5</span>
      )}
    </div>
  )
}

export default function FactoriesPage() {
  const { user, loading } = useAuth()
  const [factories, setFactories] = useState<Factory[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')

  // 新增/編輯 Modal
  const [showModal, setShowModal] = useState(false)
  const [editTarget, setEditTarget] = useState<Factory | null>(null)
  const [form, setForm] = useState<FactoryCreate>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // 詳情 Modal
  const [selected, setSelected] = useState<Factory | null>(null)

  useEffect(() => {
    if (!user) return
    factoryAPI
      .list()
      .then(setFactories)
      .catch(() => setError('無法載入工廠清單'))
      .finally(() => setListLoading(false))
  }, [user])

  function openAddModal() {
    setEditTarget(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setShowModal(true)
  }

  function openEditModal(factory: Factory, e: React.MouseEvent) {
    e.stopPropagation()
    setEditTarget(factory)
    setForm({
      name: factory.name,
      process_types: factory.process_types || [],
      rating: factory.rating,
      contact: factory.contact || '',
    })
    setFormError('')
    setShowModal(true)
  }

  function toggleProcess(proc: string) {
    setForm(f => ({
      ...f,
      process_types: f.process_types?.includes(proc)
        ? f.process_types.filter(p => p !== proc)
        : [...(f.process_types || []), proc],
    }))
  }

  async function handleSubmit() {
    setFormError('')
    if (!form.name.trim()) {
      setFormError('請填寫工廠名稱')
      return
    }
    setSubmitting(true)
    try {
      const payload: FactoryCreate = {
        name: form.name.trim(),
        process_types: form.process_types,
        rating: form.rating,
        contact: form.contact || undefined,
      }
      if (editTarget) {
        const updated = await factoryAPI.update(editTarget.id, payload)
        setFactories(prev => prev.map(f => f.id === updated.id ? updated : f))
        if (selected?.id === updated.id) setSelected(updated)
      } else {
        const created = await factoryAPI.create(payload)
        setFactories(prev => [created, ...prev])
      }
      setShowModal(false)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setFormError(err?.detail || '操作失敗，請稍後再試')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('確定要刪除此工廠？此操作無法復原。')) return
    try {
      await factoryAPI.delete(id)
      setFactories(prev => prev.filter(f => f.id !== id))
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
            <h1 className="text-2xl font-bold text-steel-900">工廠資料庫</h1>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="font-semibold text-steel-700">{factories.length}</span> 間合作工廠
            </p>
          </div>
          <button onClick={openAddModal} className="btn-accent px-4 py-2 text-sm">
            + 新增工廠
          </button>
        </div>

        {/* Error */}
        {error && <div className="error-banner mb-4">{error}</div>}

        {/* Grid / List */}
        {listLoading ? (
          <div className="flex justify-center py-16">
            <span className="spinner text-steel-400" />
          </div>
        ) : factories.length === 0 ? (
          <div className="card p-12 text-center text-steel-400">
            <p className="text-4xl mb-3">🏭</p>
            <p className="font-medium text-steel-600">還沒有工廠資料</p>
            <p className="text-sm mt-1">點擊右上角「新增工廠」開始建立供應商資料庫</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {factories.map((factory) => (
              <div
                key={factory.id}
                className="card p-5 cursor-pointer hover:shadow-md transition-shadow group"
                onClick={() => setSelected(factory)}
              >
                {/* 工廠名 + 評分 */}
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-steel-900 group-hover:text-amber-600 transition-colors">
                      {factory.name}
                    </h3>
                    {factory.rating && (
                      <div className="flex items-center gap-1 mt-1">
                        <span className="text-amber-400 text-sm">{'★'.repeat(Math.round(factory.rating))}</span>
                        <span className={`text-xs font-medium ${RATING_COLOR(factory.rating)}`}>
                          {factory.rating.toFixed(1)}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={(e) => openEditModal(factory, e)}
                    className="text-steel-400 hover:text-steel-600 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    編輯
                  </button>
                </div>

                {/* 製程標籤 */}
                {factory.process_types && factory.process_types.length > 0 ? (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {factory.process_types.slice(0, 4).map(p => (
                      <span key={p} className="bg-steel-100 text-steel-600 text-xs px-2 py-0.5 rounded-full">
                        {p}
                      </span>
                    ))}
                    {factory.process_types.length > 4 && (
                      <span className="bg-steel-100 text-steel-400 text-xs px-2 py-0.5 rounded-full">
                        +{factory.process_types.length - 4}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-steel-400 text-xs mb-3">未設定製程</p>
                )}

                {/* 聯絡方式 */}
                {factory.contact && (
                  <p className="text-steel-500 text-xs truncate">{factory.contact}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ── 新增/編輯 Modal ── */}
      {showModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 px-4 py-8 overflow-y-auto"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-steel-900 text-lg">
                {editTarget ? '編輯工廠資料' : '新增工廠'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">
                  工廠名稱 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="例：鉅鑫精密加工廠"
                  className="input-field w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-2">擅長製程</label>
                <div className="flex flex-wrap gap-2">
                  {PROCESS_OPTIONS.map(proc => (
                    <button
                      key={proc}
                      type="button"
                      onClick={() => toggleProcess(proc)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                        form.process_types?.includes(proc)
                          ? 'bg-amber-400 text-steel-900 border-amber-400 font-medium'
                          : 'border-steel-200 text-steel-600 hover:border-amber-300 hover:text-amber-700'
                      }`}
                    >
                      {proc}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">評分</label>
                <StarRating
                  value={form.rating || 0}
                  onChange={v => setForm(f => ({ ...f, rating: v }))}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-steel-600 mb-1.5">聯絡方式</label>
                <input
                  type="text"
                  value={form.contact}
                  onChange={e => setForm(f => ({ ...f, contact: e.target.value }))}
                  placeholder="電話、Email 或聯絡人"
                  className="input-field w-full"
                />
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-600 text-sm hover:bg-steel-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 btn-accent py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? '儲存中…' : editTarget ? '儲存變更' : '建立工廠'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 工廠詳情 Modal ── */}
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
              <div>
                <h2 className="font-bold text-steel-900 text-lg">{selected.name}</h2>
                {selected.rating && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-amber-400">
                      {'★'.repeat(Math.round(selected.rating))}
                      {'☆'.repeat(5 - Math.round(selected.rating))}
                    </span>
                    <span className={`text-sm font-medium ${RATING_COLOR(selected.rating)}`}>
                      {selected.rating.toFixed(1)} / 5.0
                    </span>
                  </div>
                )}
              </div>
              <button onClick={() => setSelected(null)} className="text-steel-400 hover:text-steel-600 text-xl">✕</button>
            </div>

            {/* 製程能力 */}
            <div className="mb-4">
              <p className="text-xs font-semibold text-steel-500 uppercase tracking-wide mb-2">製程能力</p>
              {selected.process_types && selected.process_types.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selected.process_types.map(p => (
                    <span key={p} className="bg-amber-50 text-amber-800 border border-amber-200 text-xs px-3 py-1 rounded-full font-medium">
                      {p}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-steel-400 text-sm">未設定製程</p>
              )}
            </div>

            {/* 聯絡資訊 */}
            {selected.contact && (
              <div className="mb-4">
                <p className="text-xs font-semibold text-steel-500 uppercase tracking-wide mb-2">聯絡方式</p>
                <div className="bg-steel-50 rounded-lg p-3">
                  <p className="text-steel-800 text-sm">{selected.contact}</p>
                </div>
              </div>
            )}

            {/* 建立日期 */}
            <div className="text-xs text-steel-400 mb-5">
              建立於 {new Date(selected.created_at).toLocaleDateString('zh-TW')}
            </div>

            <div className="flex gap-3">
              <button
                onClick={(e) => { openEditModal(selected, e as React.MouseEvent); setSelected(null) }}
                className="flex-1 py-2.5 rounded-xl border border-steel-200 text-steel-700 text-sm hover:bg-steel-50 transition-colors font-medium"
              >
                編輯資料
              </button>
              <button
                onClick={() => handleDelete(selected.id)}
                className="px-4 py-2.5 rounded-xl border border-red-200 text-red-500 text-sm hover:bg-red-50 transition-colors"
              >
                刪除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
