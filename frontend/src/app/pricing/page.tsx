'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/useAuth'
import { stripeAPI } from '@/lib/api'
import TopNav from '@/components/TopNav'
import type { StripeStatus } from '@/types'

function PricingPageInner() {
  const { user, loading } = useAuth()
  const searchParams = useSearchParams()
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [error, setError] = useState('')
  const [planStatus, setPlanStatus] = useState<StripeStatus | null>(null)

  const success  = searchParams.get('success')  === '1'
  const canceled = searchParams.get('canceled') === '1'

  useEffect(() => {
    if (!user) return
    stripeAPI.getStatus().then(setPlanStatus).catch(() => {})
  }, [user])

  async function handleUpgrade() {
    setCheckoutLoading(true)
    setError('')
    try {
      const { url } = await stripeAPI.createCheckout()
      window.location.href = url
    } catch {
      setError('無法建立付款頁面，請稍後再試')
      setCheckoutLoading(false)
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

      <main className="max-w-4xl mx-auto px-4 py-12">
        {/* 付款成功提示 */}
        {success && (
          <div className="mb-8 bg-green-50 border border-green-300 rounded-2xl px-6 py-4 flex items-start gap-3">
            <span className="text-2xl">🎉</span>
            <div>
              <p className="font-semibold text-green-800">付款成功！已升級至 Pro 方案</p>
              <p className="text-sm text-green-600 mt-1">您現在可以無限次使用 AI 報價功能。</p>
              <Link href="/dashboard" className="text-sm text-green-700 underline mt-2 inline-block">
                回到主控台 →
              </Link>
            </div>
          </div>
        )}

        {/* 付款取消提示 */}
        {canceled && (
          <div className="mb-8 bg-steel-100 border border-steel-200 rounded-2xl px-6 py-4">
            <p className="text-steel-600 text-sm">付款已取消，隨時可以重新升級。</p>
          </div>
        )}

        {/* 標題 */}
        <div className="text-center mb-12">
          <h1 className="text-3xl font-bold text-steel-900 mb-3">選擇方案</h1>
          <p className="text-steel-500">按月付費，隨時可取消</p>
        </div>

        {/* 方案卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">

          {/* 免費版 */}
          <div className="bg-white rounded-2xl border border-steel-200 p-8">
            <div className="mb-6">
              <p className="text-sm font-semibold text-steel-500 uppercase tracking-wide mb-2">免費版</p>
              <div className="flex items-end gap-1">
                <span className="text-4xl font-bold text-steel-900">NT$0</span>
                <span className="text-steel-400 mb-1">/月</span>
              </div>
            </div>

            <ul className="space-y-3 mb-8">
              {[
                { ok: true,  text: 'AI 報價 5 次/月' },
                { ok: true,  text: '完整 ERP 功能' },
                { ok: true,  text: 'Email RFQ 解析' },
                { ok: true,  text: '詢價單 / 訂單管理' },
                { ok: false, text: '圖紙 / 3D 檔 AI 分析（每次消耗額度）' },
                { ok: false, text: '無限 AI 報價次數' },
                { ok: false, text: 'PDF 報價單匯出（每次消耗額度）' },
              ].map(({ ok, text }) => (
                <li key={text} className="flex items-start gap-2.5 text-sm">
                  <span className={ok ? 'text-green-500 mt-0.5' : 'text-steel-300 mt-0.5'}>
                    {ok ? '✓' : '✗'}
                  </span>
                  <span className={ok ? 'text-steel-700' : 'text-steel-400'}>{text}</span>
                </li>
              ))}
            </ul>

            {planStatus && !planStatus.is_pro ? (
              <div className="w-full py-3 rounded-xl border border-steel-200 text-center text-steel-500 text-sm font-medium">
                目前使用中（{planStatus.used}/{planStatus.limit} 次）
              </div>
            ) : (
              <div className="w-full py-3 rounded-xl border border-steel-200 text-center text-steel-400 text-sm">
                基本方案
              </div>
            )}
          </div>

          {/* Pro 版 */}
          <div className="bg-white rounded-2xl border-2 border-amber-400 p-8 relative shadow-lg">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-amber-400 text-white text-xs font-bold px-4 py-1 rounded-full">
              推薦方案
            </span>

            <div className="mb-6">
              <p className="text-sm font-semibold text-amber-600 uppercase tracking-wide mb-2">Pro 方案</p>
              <div className="flex items-end gap-1">
                <span className="text-4xl font-bold text-steel-900">NT$2,490</span>
                <span className="text-steel-400 mb-1">/月</span>
              </div>
            </div>

            <ul className="space-y-3 mb-8">
              {[
                '一切免費版功能',
                '✦ AI 報價<strong>無限次數</strong>',
                '✦ 圖紙 / 3D 檔 AI 精準分析',
                '✦ PDF 報價單無限匯出',
                '✦ 優先客服支援',
              ].map((text) => (
                <li key={text} className="flex items-start gap-2.5 text-sm">
                  <span className="text-amber-500 mt-0.5 font-bold">✓</span>
                  <span
                    className="text-steel-700"
                    dangerouslySetInnerHTML={{ __html: text }}
                  />
                </li>
              ))}
            </ul>

            {error && (
              <p className="text-red-600 text-xs mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {planStatus?.is_pro ? (
              <div className="w-full py-3 rounded-xl bg-green-50 border border-green-200 text-center text-green-700 text-sm font-medium">
                ✅ 目前已是 Pro 方案
              </div>
            ) : (
              <button
                onClick={handleUpgrade}
                disabled={checkoutLoading || !user}
                className="btn-accent w-full flex items-center justify-center gap-2"
              >
                {checkoutLoading && <span className="spinner" />}
                {checkoutLoading ? '跳轉至付款頁…' : !user ? '請先登入' : '立即升級 Pro'}
              </button>
            )}
          </div>
        </div>

        {/* FAQ */}
        <div className="mt-16 max-w-2xl mx-auto">
          <h2 className="text-lg font-bold text-steel-900 mb-6 text-center">常見問題</h2>
          <div className="space-y-4">
            {[
              {
                q: '可以隨時取消嗎？',
                a: '可以。訂閱期間任何時候都能取消，取消後方案將在當期結束後恢復為免費版。',
              },
              {
                q: '付款方式有哪些？',
                a: '透過 Stripe 支援信用卡付款（Visa、Mastercard、JCB 等）。',
              },
              {
                q: '免費版的 5 次是怎麼計算的？',
                a: '每個自然月重置一次，從每月 1 日起算，上月未使用的次數不累計。',
              },
              {
                q: '升級後立即生效嗎？',
                a: '付款成功後立即升級，不需等待。若有任何問題請聯絡客服。',
              },
            ].map(({ q, a }) => (
              <div key={q} className="bg-white rounded-xl border border-steel-200 p-5">
                <p className="font-semibold text-steel-800 text-sm mb-1.5">{q}</p>
                <p className="text-steel-500 text-sm">{a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="text-center mt-10">
          <Link href="/dashboard" className="text-steel-400 text-sm hover:text-steel-600">
            ← 回到主控台
          </Link>
        </div>
      </main>
    </div>
  )
}

export default function PricingPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-steel-50">
        <span className="spinner text-steel-400" />
      </div>
    }>
      <PricingPageInner />
    </Suspense>
  )
}
