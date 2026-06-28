'use client'

import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { authAPI } from '@/lib/api'
import type { AuthResponse } from '@/types'
import ThemeSwitcher from '@/components/ThemeSwitcher'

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
    { href: '/dashboard', label: '主控台' },
    { href: '/rfq',       label: '詢價管理' },
    { href: '/inquiry',   label: '詢價單' },
    { href: '/quote',     label: 'AI 報價' },
    { href: '/products',  label: '品項主檔' },
    { href: '/orders',    label: '銷售訂單' },
    { href: '/purchases', label: '採購單' },
    { href: '/finance',   label: '財務' },
    { href: '/customers', label: '客戶管理' },
    { href: '/factories', label: '工廠資料庫' },
    { href: '/pricing',   label: '⭐ 升級' },
    { href: '/settings',  label: '⚙ 設定' },
  ]

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 50,
      background: 'var(--topbar-bg, #102a43)',
      borderBottom: '1px solid var(--card-border, rgba(255,255,255,0.08))',
      backdropFilter: 'blur(20px)',
    }}>
      <div style={{
        maxWidth: 1400,
        margin: '0 auto',
        padding: '0 24px',
        height: 56,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}>
        {/* Brand */}
        <Link href="/dashboard" style={{
          display: 'flex', alignItems: 'center', gap: 6,
          fontWeight: 800, fontSize: 15, letterSpacing: '-0.3px',
          textDecoration: 'none', color: 'var(--text-main)',
          flexShrink: 0,
        }}>
          Manufacture<span style={{ color: 'var(--primary)' }}>AI</span>
        </Link>

        {/* Nav links */}
        <nav style={{
          display: 'flex', alignItems: 'center', gap: 2,
          overflowX: 'auto', flex: 1, padding: '0 8px',
        }}>
          {links.map(({ href, label }) => {
            const isActive = pathname === href || pathname.startsWith(href + '/')
            const isPricing = href === '/pricing'
            return (
              <Link
                key={href}
                href={href}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  textDecoration: 'none',
                  transition: 'background 0.15s, color 0.15s',
                  background: isActive ? 'var(--primary-dim)' : 'transparent',
                  color: isActive ? 'var(--primary)' : isPricing ? 'var(--accent)' : 'var(--text-sub)',
                }}
              >
                {label}
              </Link>
            )
          })}
        </nav>

        {/* Right: ThemeSwitcher + user + logout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <ThemeSwitcher />
          {user && (
            <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>{user.full_name}</span>
          )}
          <button
            onClick={handleLogout}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 13, color: 'var(--text-sub)', transition: 'color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-main)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-sub)')}
          >
            登出
          </button>
        </div>
      </div>
    </header>
  )
}
