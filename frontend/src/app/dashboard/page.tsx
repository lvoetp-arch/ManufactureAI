'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/useAuth'
import { rfqAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { RFQItem } from '@/types'

const STATUS_LABEL: Record<RFQItem['status'], { label: string; color: string }> = {
  pending:  { label: '待報價', color: 'bg-yellow-100 text-yellow-800' },
  quoted:   { label: '已報價', color: 'bg-blue-100 text-blue-800' },
  accepted: { label: '已接受', color: 'bg-green-100 text-green-800' },
  rejected: { label: '已拒絕', color: 'bg-red-100 text-red-800' },
}

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const [rfqs, setRfqs] = useState<RFQItem[]>([])
  const [rfqLoading, setRfqLoading] = useState(true)
  const [rfqError, setRfqError] = useState('')

  useEffect(() => {
    if (!user) return

    rfqAPI
      .list()
      .then(setRfqs)
      .catch(() => setRfqError('無法載入 RFQ 清單'))
      .finally(() => setRfqLoading(false))
  }, [user])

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
        {/* Welcome */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-steel-900">
            歡迎回來，{user?.full_name} 👋
          </h1>
          {user?.company_name && (
            <p className="text-steel-500 mt-1 text-sm">{user.company_name}</p>
          )}
        </div>

        {/* Quick action cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          <Link href="/quote" className="card p-6 hover:shadow-md transition-shadow group">
            <div className="text-3xl mb-3">🤖</div>
            <h3 className="font-semibold text-steel-900 group-hover:text-amber-600 transition-colors">
              AI 快速報價
            </h3>
            <p className="text-steel-500 text-sm mt-1">
              輸入零件規格，Gemini AI 秒速生成報價
            </p>
          </Link>

          <div className="card p-6">
            <div className="text-3xl mb-3">📋</div>
            <h3 className="font-semibold text-steel-900">詢價單管理</h3>
            <p className="text-steel-500 text-sm mt-1">
              共 <span className="text-steel-900 font-bold">{rfqs.length}</span> 筆詢價記錄
            </p>
          </div>

          <div className="card p-6">
            <div className="text-3xl mb-3">📊</div>
            <h3 className="font-semibold text-steel-900">報價統計</h3>
            <p className="text-steel-500 text-sm mt-1">
              已接受{' '}
              <span className="text-green-600 font-bold">
                {rfqs.filter((r) => r.status === 'accepted').length}
              </span>{' '}
              筆
            </p>
          </div>
        </div>

        {/* RFQ Table */}
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-steel-100 flex items-center justify-between">
            <h2 className="font-semibold text-steel-900">最近詢價單</h2>
            <Link href="/quote" className="btn-accent text-xs px-3 py-1.5">
              + 新增報價
            </Link>
          </div>

          {rfqLoading ? (
            <div className="flex items-center justify-center py-12">
              <span className="spinner text-steel-400" />
            </div>
          ) : rfqError ? (
            <div className="error-banner m-4">{rfqError}</div>
          ) : rfqs.length === 0 ? (
            <div className="text-center py-16 text-steel-400">
              <p className="text-4xl mb-3">📭</p>
              <p className="font-medium">還沒有詢價記錄</p>
              <p className="text-sm mt-1">
                前往{' '}
                <Link href="/quote" className="text-amber-600 underline">
                  AI 報價
                </Link>{' '}
                建立第一筆
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-steel-50 border-b border-steel-100">
                  <tr>
                    {['零件名稱', '材料', '加工', '數量', '狀態', '建立日期'].map(
                      (h) => (
                        <th
                          key={h}
                          className="text-left px-6 py-3 text-xs font-semibold text-steel-500 uppercase tracking-wide"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-steel-50">
                  {rfqs.map((rfq) => {
                    const statusCfg = STATUS_LABEL[rfq.status]
                    return (
                      <tr key={rfq.id} className="hover:bg-steel-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-steel-900">
                          {rfq.part_name}
                        </td>
                        <td className="px-6 py-4 text-steel-600">{rfq.material}</td>
                        <td className="px-6 py-4 text-steel-600">{rfq.process}</td>
                        <td className="px-6 py-4 text-steel-600">
                          {rfq.quantity.toLocaleString()}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${statusCfg.color}`}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-steel-500">
                          {new Date(rfq.created_at).toLocaleDateString('zh-TW')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
