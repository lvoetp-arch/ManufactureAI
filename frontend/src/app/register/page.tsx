'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { authAPI } from '@/lib/api'
import type { APIError } from '@/types'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    full_name: '',
    company_name: '',
    email: '',
    password: '',
    confirm_password: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function handleChange(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (form.password !== form.confirm_password) {
      setError('兩次密碼輸入不一致')
      return
    }

    if (form.password.length < 8) {
      setError('密碼至少需要 8 個字元')
      return
    }

    setLoading(true)

    try {
      await authAPI.register({
        email: form.email,
        password: form.password,
        full_name: form.full_name,
        company_name: form.company_name || undefined,
      })
      router.push('/dashboard')
    } catch (err: unknown) {
      const apiErr = err as APIError
      setError(apiErr?.detail || '註冊失敗，請稍後再試')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-steel-50 px-4 py-12">
      {/* Logo */}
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
        <h1 className="text-lg font-semibold text-steel-900 mb-6">建立帳號</h1>

        {error && (
          <div className="error-banner mb-4">
            <span>⚠</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="form-label" htmlFor="full_name">
              姓名 <span className="text-red-500">*</span>
            </label>
            <input
              id="full_name"
              type="text"
              required
              className="input-field"
              placeholder="王小明"
              value={form.full_name}
              onChange={(e) => handleChange('full_name', e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="company_name">
              公司名稱
            </label>
            <input
              id="company_name"
              type="text"
              className="input-field"
              placeholder="台灣精密零件有限公司（選填）"
              value={form.company_name}
              onChange={(e) => handleChange('company_name', e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="email">
              電子信箱 <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="input-field"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="password">
              密碼 <span className="text-red-500">*</span>
            </label>
            <input
              id="password"
              type="password"
              required
              className="input-field"
              placeholder="至少 8 個字元"
              value={form.password}
              onChange={(e) => handleChange('password', e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="confirm_password">
              確認密碼 <span className="text-red-500">*</span>
            </label>
            <input
              id="confirm_password"
              type="password"
              required
              className="input-field"
              placeholder="再輸入一次密碼"
              value={form.confirm_password}
              onChange={(e) => handleChange('confirm_password', e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full mt-2"
          >
            {loading && <span className="spinner" />}
            {loading ? '建立中…' : '建立帳號'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-steel-500">
          已有帳號？{' '}
          <Link href="/login" className="text-steel-800 font-semibold hover:text-amber-600 underline">
            前往登入
          </Link>
        </p>
      </div>
    </div>
  )
}
