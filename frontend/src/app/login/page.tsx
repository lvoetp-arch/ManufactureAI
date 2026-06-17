'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { authAPI } from '@/lib/api'
import type { APIError } from '@/types'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await authAPI.login({ email, password })
      router.push('/dashboard')
    } catch (err: unknown) {
      const apiErr = err as APIError
      setError(apiErr?.detail || '登入失敗，請檢查帳號與密碼')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-steel-50 px-4">
      {/* Logo / Brand */}
      <div className="mb-8 text-center">
        <div className="inline-flex items-center gap-2 mb-2">
          <span className="text-2xl font-bold text-steel-900 tracking-tight">
            Manufacture<span className="text-amber-500">AI</span>
          </span>
        </div>
        <p className="text-steel-500 text-sm">AI 智能報價系統</p>
      </div>

      {/* Card */}
      <div className="card w-full max-w-sm p-8">
        <h1 className="text-lg font-semibold text-steel-900 mb-6">登入帳號</h1>

        {error && (
          <div className="error-banner mb-4">
            <span>⚠</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="form-label" htmlFor="email">
              電子信箱
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="input-field"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="password">
              密碼
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              className="input-field"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full mt-2"
          >
            {loading && <span className="spinner" />}
            {loading ? '登入中…' : '登入'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-steel-500">
          還沒有帳號？{' '}
          <Link href="/register" className="text-steel-800 font-semibold hover:text-amber-600 underline">
            立即註冊
          </Link>
        </p>
      </div>
    </div>
  )
}
