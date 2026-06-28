'use client'

import { useState, useEffect, useRef } from 'react'

export type ThemeName = 'dark' | 'light' | 'midnight' | 'ironman' | 'cream'

const THEMES: {
  id: ThemeName
  name: string
  desc: string
  dots: [string, string, string]
  dotBorder?: string
}[] = [
  {
    id: 'dark',
    name: 'Dark Violet',
    desc: '預設 · 深色紫調',
    dots: ['#0d0d0f', '#7c6af7', '#4ecdc4'],
    dotBorder: 'rgba(255,255,255,0.2)',
  },
  {
    id: 'light',
    name: '日光',
    desc: '淺色 · 清晰護眼',
    dots: ['#f0f2f7', '#6457e8', '#2db8b0'],
    dotBorder: 'rgba(0,0,0,0.15)',
  },
  {
    id: 'midnight',
    name: '深海',
    desc: '深藍 · 科技冷靜',
    dots: ['#080e1a', '#4a80f5', '#38d9c0'],
    dotBorder: 'rgba(100,150,255,0.3)',
  },
  {
    id: 'ironman',
    name: '鋼鐵人',
    desc: '鋼鐵藍灰 · 暗紅金',
    dots: ['#12151c', '#c0392b', '#b8902a'],
    dotBorder: 'rgba(180,40,40,0.35)',
  },
  {
    id: 'cream',
    name: '米白',
    desc: '奶油底 · 溫暖典雅',
    dots: ['#f5f0e8', '#8b6f47', '#c0856a'],
    dotBorder: 'rgba(180,160,120,0.4)',
  },
]

const STORAGE_KEY = 'mai-theme'

export function applyTheme(name: ThemeName) {
  const root = document.documentElement
  if (name === 'dark') {
    root.removeAttribute('data-theme')
  } else {
    root.setAttribute('data-theme', name)
  }
  localStorage.setItem(STORAGE_KEY, name)
}

export function getStoredTheme(): ThemeName {
  if (typeof window === 'undefined') return 'dark'
  return (localStorage.getItem(STORAGE_KEY) as ThemeName) || 'dark'
}

export default function ThemeSwitcher() {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState<ThemeName>('dark')
  const panelRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const stored = getStoredTheme()
    setCurrent(stored)
    applyTheme(stored)
  }, [])

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        btnRef.current  && !btnRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  function handleSelect(id: ThemeName) {
    setCurrent(id)
    applyTheme(id)
    setOpen(false)
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        ref={btnRef}
        className="theme-switcher-fab"
        onClick={() => setOpen(v => !v)}
        title="切換主題"
        aria-label="切換主題"
      >
        🎨
      </button>

      {open && (
        <div ref={panelRef} className="theme-switcher-panel">
          <div className="theme-switcher-title">選擇主題配色</div>
          <div className="theme-grid">
            {THEMES.map(t => (
              <button
                key={t.id}
                className={`theme-opt${current === t.id ? ' active' : ''}`}
                onClick={() => handleSelect(t.id)}
                style={t.id === 'cream' ? { gridColumn: '1 / -1' } : undefined}
              >
                <div className="theme-swatches">
                  {t.dots.map((color, i) => (
                    <div
                      key={i}
                      className="ts-dot"
                      style={{
                        background: color,
                        border: i === 0 && t.dotBorder ? `1px solid ${t.dotBorder}` : undefined,
                      }}
                    />
                  ))}
                </div>
                <div className="theme-opt-name">{t.name}</div>
                <div className="theme-opt-desc">{t.desc}</div>
              </button>
            ))}
          </div>
          <div className="theme-switcher-tip">
            💡 主題偏好儲存於本機，重新整理後自動套用
          </div>
        </div>
      )}
    </div>
  )
}
