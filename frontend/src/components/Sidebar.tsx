'use client'

import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { authAPI } from '@/lib/api'
import { useAuth } from '@/lib/useAuth'
import ThemeSwitcher from '@/components/ThemeSwitcher'

const NAV_SECTIONS = [
  {
    label: '主要功能',
    items: [
      { href: '/dashboard',  icon: '📊', label: '總覽 Dashboard' },
      { href: '/quote',      icon: '🤖', label: 'AI 報價' },
      { href: '/rfq',        icon: '📧', label: '詢價管理' },
      { href: '/inquiry',    icon: '📋', label: '詢價單' },
      { href: '/orders',     icon: '📦', label: '訂單總覽' },
    ],
  },
  {
    label: '業務管理',
    items: [
      { href: '/factories',  icon: '🏭', label: '工廠管理' },
      { href: '/customers',  icon: '👥', label: '客戶管理' },
      { href: '/purchases',  icon: '🛒', label: '採購單' },
      { href: '/products',   icon: '📦', label: '品項主檔' },
    ],
  },
  {
    label: '財務',
    items: [
      { href: '/finance',    icon: '💰', label: '財務總覽' },
    ],
  },
  {
    label: '設定',
    items: [
      { href: '/pricing',    icon: '⭐', label: '升級方案' },
      { href: '/settings',   icon: '⚙️', label: '帳號設定' },
    ],
  },
]

export default function Sidebar() {
  const router = useRouter()
  const pathname = usePathname()
  const { user } = useAuth()

  function handleLogout() {
    authAPI.logout()
    router.push('/login')
  }

  const initial = user?.full_name?.[0] ?? '?'

  return (
    <nav style={{
      width: 'var(--sidebar-w, 220px)',
      background: 'var(--sidebar-bg)',
      borderRight: '1px solid var(--card-border)',
      display: 'flex',
      flexDirection: 'column',
      position: 'fixed',
      top: 0,
      left: 0,
      bottom: 0,
      zIndex: 100,
      overflowY: 'auto',
    }}>
      {/* Logo */}
      <div style={{
        padding: '20px 20px 16px',
        borderBottom: '1px solid var(--card-border)',
        flexShrink: 0,
      }}>
        <Link href="/dashboard" style={{ textDecoration: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32,
              background: 'linear-gradient(135deg, var(--primary), var(--accent))',
              borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 16, flexShrink: 0,
            }}>⚡</div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)' }}>
                Manufacture<span style={{ color: 'var(--primary)' }}>AI</span>
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-sub)', marginTop: 1 }}>
                Taiwan ERP Platform
              </div>
            </div>
          </div>
        </Link>
      </div>

      {/* Nav */}
      <div style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} style={{ marginBottom: 20 }}>
            <div style={{
              fontSize: 10, fontWeight: 600, letterSpacing: '0.08em',
              textTransform: 'uppercase', color: 'var(--text-sub)',
              padding: '0 10px 8px',
            }}>
              {section.label}
            </div>
            {section.items.map(({ href, icon, label }) => {
              const isActive = pathname === href || pathname.startsWith(href + '/')
              const isPricing = href === '/pricing'
              return (
                <Link
                  key={href}
                  href={href}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: isActive ? 600 : 400,
                    textDecoration: 'none',
                    transition: 'all 0.15s',
                    marginBottom: 2,
                    background: isActive ? 'var(--primary-dim)' : 'transparent',
                    color: isActive ? 'var(--primary)' : isPricing ? 'var(--accent)' : 'var(--text-sub)',
                  }}
                  onMouseEnter={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'var(--card)'
                      e.currentTarget.style.color = 'var(--text-main)'
                    }
                  }}
                  onMouseLeave={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'transparent'
                      e.currentTarget.style.color = isPricing ? 'var(--accent)' : 'var(--text-sub)'
                    }
                  }}
                >
                  <span style={{ fontSize: 15, flexShrink: 0 }}>{icon}</span>
                  {label}
                </Link>
              )
            })}
          </div>
        ))}
      </div>

      {/* Footer: user + theme + logout */}
      <div style={{
        padding: '14px 16px',
        borderTop: '1px solid var(--card-border)',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          {/* Avatar */}
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--primary), var(--accent))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0,
          }}>
            {initial}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.full_name ?? '—'}
            </div>
            {user?.company_name && (
              <div style={{ fontSize: 10, color: 'var(--text-sub)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.company_name}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <ThemeSwitcher />
          <button
            onClick={handleLogout}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 12, color: 'var(--text-sub)', transition: 'color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-sub)')}
          >
            登出
          </button>
        </div>
      </div>
    </nav>
  )
}
