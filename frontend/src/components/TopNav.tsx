'use client'

import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { authAPI } from '@/lib/api'
import type { AuthResponse } from '@/types'

interface NavProps {
  user: AuthResponse['user'] | null
}

export default function TopNav({ user }: NavProps) {
  const router = useRouter()
  const pathname = usePathname()

  function handleLogout() {
    authAPI.logout()
    router.push('/login')
  }

  const links = [
    { href: '/dashboard',  label: '主控台' },
    { href: '/rfq',        label: '詢價管理' },
    { href: '/inquiry',    label: '詢價單' },
    { href: '/quote',      label: 'AI 報價' },
    { href: '/products',   label: '品項主檔' },
    { href: '/orders',     label: '銷售訂單' },
    { href: '/purchases',  label: '採購單' },
    { href: '/finance',    label: '財務' },
    { href: '/customers',  label: '客戶管理' },
    { href: '/factories',  label: '工廠資料庫' },
    { href: '/pricing',    label: '⭐ 升級' },
    { href: '/settings',   label: '⚙ 設定' },
  ]

  return (
    <header className="sticky top-0 z-50 bg-steel-900 border-b border-steel-700">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
        {/* Brand */}
        <Link href="/dashboard" className="flex items-center gap-2 text-white font-bold tracking-tight shrink-0">
          Manufacture<span className="text-amber-400">AI</span>
        </Link>

        {/* Nav links */}
        <nav className="hidden md:flex items-center gap-1 overflow-x-auto">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`px-3 py-1.5 text-sm rounded-lg font-medium transition-colors whitespace-nowrap ${
                pathname === href || pathname.startsWith(href + '/')
                  ? 'bg-steel-700 text-white'
                  : href === '/pricing'
                  ? 'text-amber-400 hover:text-amber-300 hover:bg-steel-800'
                  : 'text-steel-300 hover:text-white hover:bg-steel-800'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* User + logout */}
        <div className="flex items-center gap-3 shrink-0">
          {user && (
            <span className="text-steel-400 text-xs hidden lg:block">
              {user.full_name}
            </span>
          )}
          <button
            onClick={handleLogout}
            className="text-steel-300 hover:text-white text-sm transition-colors"
          >
            登出
          </button>
        </div>
      </div>
    </header>
  )
}
