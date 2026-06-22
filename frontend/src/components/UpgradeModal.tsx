'use client'

import { useState } from 'react'
import { stripeAPI } from '@/lib/api'

interface UpgradeModalProps {
  used: number
  limit: number
  onClose: () => void
}

export default function UpgradeModal({ used, limit, onClose }: UpgradeModalProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleUpgrade() {
    setLoading(true)
    setError('')
    try {
      const { url } = await stripeAPI.createCheckout()
      window.location.href = url
    } catch {
      setError('無法建立付款頁面，請稍後再試')
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Icon */}
        <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-3xl">🚀</span>
        </div>

        {/* Title */}
        <h2 className="text-xl font-bold text-steel-900 mb-2">已達免費版上限</h2>
        <p className="text-steel-500 text-sm mb-6">
          免費版每月限 <strong className="text-steel-800">{limit} 次</strong> AI 報價，
          本月已使用 <strong className="text-amber-600">{used} 次</strong>。
          升級 Pro 方案享無限報價次數。
        </p>

        {/* Plan comparison */}
        <div className="grid grid-cols-2 gap-3 mb-6 text-sm">
          <div className="border border-steel-200 rounded-xl p-4">
            <p className="text-steel-400 text-xs font-medium mb-2">免費版</p>
            <p className="text-2xl font-bold text-steel-900 mb-1">NT$0</p>
            <p className="text-xs text-steel-400">/月</p>
            <ul className="mt-3 space-y-1 text-xs text-steel-500 text-left">
              <li>✓ AI 報價 {limit} 次/月</li>
              <li>✓ 基本 ERP 功能</li>
              <li>✓ Email RFQ 解析</li>
            </ul>
          </div>

          <div className="border-2 border-amber-400 rounded-xl p-4 bg-amber-50 relative">
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-400 text-white text-xs font-bold px-3 py-0.5 rounded-full">
              推薦
            </span>
            <p className="text-amber-700 text-xs font-medium mb-2">Pro 方案</p>
            <p className="text-2xl font-bold text-steel-900 mb-1">NT$999</p>
            <p className="text-xs text-steel-400">/月</p>
            <ul className="mt-3 space-y-1 text-xs text-amber-800 text-left">
              <li>✓ AI 報價<strong>無限次數</strong></li>
              <li>✓ 完整 ERP 功能</li>
              <li>✓ 圖紙 / 3D 檔分析</li>
              <li>✓ PDF 報價單匯出</li>
            </ul>
          </div>
        </div>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
            {error}
          </div>
        )}

        <button
          onClick={handleUpgrade}
          disabled={loading}
          className="btn-accent w-full mb-3 flex items-center justify-center gap-2"
        >
          {loading && <span className="spinner" />}
          {loading ? '跳轉中…' : '升級 Pro — NT$999/月'}
        </button>

        <button
          onClick={onClose}
          className="text-steel-400 text-sm hover:text-steel-600 transition-colors"
        >
          下次再說
        </button>
      </div>
    </div>
  )
}
