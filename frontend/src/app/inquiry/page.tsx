'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import TopNav from '@/components/TopNav'
import { inquiryAPI, TokenStorage } from '@/lib/api'
import type { InquiryOrder, InquiryStatus } from '@/types'

const STATUS_CONFIG: Record<InquiryStatus, { label: string; color: string }> = {
  '草稿':  { label: '草稿',  color: 'bg-steel-700 text-steel-300' },
  '已送出': { label: '已送出', color: 'bg-blue-900 text-blue-300' },
  '已簽回': { label: '已簽回', color: 'bg-emerald-900 text-emerald-300' },
  '已拒絕': { label: '已拒絕', color: 'bg-red-900 text-red-400' },
}

export default function InquiryPage() {
  const router = useRouter()
  const user = TokenStorage.getUser()

  const [items, setItems]     = useState<InquiryOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')

  const [replyTarget, setReplyTarget]   = useState<InquiryOrder | null>(null)
  const [factoryPrice, setFactoryPrice] = useState('')
  const [replyNotes, setReplyNotes]     = useState('')
  const [replying, setReplying]         = useState(false)
  const [replyErr, setReplyErr]         = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await inquiryAPI.list()
      setItems(data)
    } catch {
      setError('載入失敗，請重試')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleReply() {
    if (!replyTarget) return
    const price = parseFloat(factoryPrice)
    if (isNaN(price) || price <= 0) {
      setReplyErr('請輸入有效的工廠報價金額')
      return
    }
    setReplying(true)
    setReplyErr('')
    try {
      const res = await inquiryAPI.reply(replyTarget.id, {
        factory_price: price,
        notes: replyNotes || undefined,
      })
      setReplyTarget(null)
      setFactoryPrice('')
      setReplyNotes('')
      await load()
      if (res.quote_id) {
        router.push(`/quote/records/${res.quote_id}`)
      }
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setReplyErr(err?.detail || '簽回失敗')
    } finally {
      setReplying(false)
    }
  }

  async function handleReject(id: string) {
    if (!confirm('確定標記此詢價單為已拒絕？')) return
    try {
      await inquiryAPI.reject(id)
      await load()
    } catch {
      alert('操作失敗')
    }
  }

  async function handleSend(id: string) {
    try {
      await inquiryAPI.send(id)
      await load()
    } catch {
      alert('操作失敗')
    }
  }

  return (
    <div className="min-h-screen bg-steel-950">
      <TopNav user={user} />

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">詢價單管理</h1>
            <p className="text-steel-400 text-sm mt-1">追蹤工廠詢價進度，簽回後自動解鎖報價草稿</p>
          </div>
          <button
            onClick={load}
            className="px-4 py-2 bg-steel-800 hover:bg-steel-700 text-steel-300 rounded-lg text-sm transition-colors"
          >
            重新整理
          </button>
        </div>

        {/* 狀態統計 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {(['草稿', '已送出', '已簽回', '已拒絕'] as InquiryStatus[]).map(s => {
            const count = items.filter(i => i.status === s).length
            const cfg = STATUS_CONFIG[s]
            return (
              <div key={s} className="bg-steel-900 border border-steel-800 rounded-xl p-4">
                <div className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${cfg.color} mb-2`}>{cfg.label}</div>
                <div className="text-2xl font-bold text-white">{count}</div>
              </div>
            )
          })}
        </div>

        {error && (
          <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-xl px-4 py-3 mb-4 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="text-center text-steel-400 py-16">載入中...</div>
        ) : items.length === 0 ? (
          <div className="text-center text-steel-400 py-16">
            <div className="text-4xl mb-3">📋</div>
            <p>尚無詢價單</p>
            <p className="text-sm mt-1">從 RFQ 確認流程自動建立</p>
          </div>
        ) : (
          <div className="bg-steel-900 border border-steel-800 rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-steel-800 text-steel-400">
                  <th className="text-left px-4 py-3 font-medium">單號</th>
                  <th className="text-left px-4 py-3 font-medium">品名</th>
                  <th className="text-left px-4 py-3 font-medium">工廠</th>
                  <th className="text-left px-4 py-3 font-medium">狀態</th>
                  <th className="text-left px-4 py-3 font-medium">工廠報價</th>
                  <th className="text-left px-4 py-3 font-medium">送出時間</th>
                  <th className="text-left px-4 py-3 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => {
                  const cfg = STATUS_CONFIG[item.status]
                  return (
                    <tr key={item.id} className="border-b border-steel-800 last:border-0 hover:bg-steel-800/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-steel-400 text-xs">
                        {item.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td className="px-4 py-3 text-white font-medium">
                        {item.product_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-steel-300">
                        {item.factory_name || <span className="text-steel-600">未指定</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${cfg.color}`}>
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {item.factory_price
                          ? <span className="text-emerald-400 font-semibold">NT${item.factory_price.toLocaleString()}</span>
                          : <span className="text-steel-600">—</span>
                        }
                      </td>
                      <td className="px-4 py-3 text-steel-500 text-xs">
                        {item.sent_at ? new Date(item.sent_at).toLocaleDateString('zh-TW') : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {item.status === '草稿' && (
                            <button
                              onClick={() => handleSend(item.id)}
                              className="px-3 py-1 bg-blue-700 hover:bg-blue-600 text-white rounded-lg text-xs transition-colors"
                            >
                              送出
                            </button>
                          )}
                          {item.status === '已送出' && (
                            <>
                              <button
                                onClick={() => {
                                  setReplyTarget(item)
                                  setFactoryPrice('')
                                  setReplyNotes('')
                                  setReplyErr('')
                                }}
                                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-xs transition-colors"
                              >
                                工廠簽回
                              </button>
                              <button
                                onClick={() => handleReject(item.id)}
                                className="px-3 py-1 bg-red-900 hover:bg-red-800 text-red-300 rounded-lg text-xs transition-colors"
                              >
                                拒絕
                              </button>
                            </>
                          )}
                          {item.status === '已簽回' && item.quote_id && (
                            <button
                              onClick={() => router.push(`/quote/records/${item.quote_id}`)}
                              className="px-3 py-1 bg-amber-700 hover:bg-amber-600 text-white rounded-lg text-xs transition-colors"
                            >
                              查看報價單
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* 簽回 Modal */}
      {replyTarget && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-steel-900 border border-steel-700 rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-bold text-white mb-1">工廠簽回</h2>
            <p className="text-steel-400 text-sm mb-5">
              {replyTarget.id.slice(0, 8).toUpperCase()}
              {replyTarget.product_name && ` — ${replyTarget.product_name}`}
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-steel-400 text-xs mb-1.5">工廠報價（NT$）*</label>
                <input
                  type="number"
                  value={factoryPrice}
                  onChange={e => setFactoryPrice(e.target.value)}
                  placeholder="請輸入工廠報回的金額"
                  className="w-full bg-steel-800 border border-steel-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-steel-400 text-xs mb-1.5">備註（選填）</label>
                <textarea
                  value={replyNotes}
                  onChange={e => setReplyNotes(e.target.value)}
                  placeholder="工廠備註、交期等..."
                  rows={3}
                  className="w-full bg-steel-800 border border-steel-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>
            </div>

            {replyErr && <p className="text-red-400 text-xs mt-3">{replyErr}</p>}

            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setReplyTarget(null)}
                disabled={replying}
                className="flex-1 px-4 py-2.5 bg-steel-800 hover:bg-steel-700 text-steel-300 rounded-xl text-sm transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleReply}
                disabled={replying}
                className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {replying ? '處理中...' : '確認簽回並解鎖報價'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
