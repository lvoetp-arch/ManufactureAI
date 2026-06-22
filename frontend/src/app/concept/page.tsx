'use client'

import { useState } from 'react'

// ─── Mock Data ────────────────────────────────────────────────────────────────

const rfqTrendData = [
  { month: '1月', rfq: 12, quoted: 10, accepted: 7 },
  { month: '2月', rfq: 19, quoted: 16, accepted: 11 },
  { month: '3月', rfq: 15, quoted: 13, accepted: 9 },
  { month: '4月', rfq: 27, quoted: 24, accepted: 18 },
  { month: '5月', rfq: 23, quoted: 20, accepted: 14 },
  { month: '6月', rfq: 31, quoted: 28, accepted: 22 },
]

const factoryData = [
  { rank: 1, name: '精工模具 (台中)', score: 98.4, orders: 47, onTime: '99%', badge: '🥇' },
  { rank: 2, name: '宏達機械 (彰化)', score: 95.1, orders: 38, onTime: '97%', badge: '🥈' },
  { rank: 3, name: '建興精密 (新竹)', score: 91.7, orders: 29, onTime: '94%', badge: '🥉' },
  { rank: 4, name: '元鑫工業 (桃園)', score: 88.3, orders: 22, onTime: '91%', badge: '' },
  { rank: 5, name: '宇聯科技 (台南)', score: 84.9, orders: 18, onTime: '89%', badge: '' },
]

const productPieData = [
  { name: 'CNC 車削件', value: 38, color: '#6366f1' },
  { name: '精密沖壓', value: 24, color: '#06b6d4' },
  { name: '鋁合金壓鑄', value: 18, color: '#8b5cf6' },
  { name: '表面處理件', value: 12, color: '#0891b2' },
  { name: '其他', value: 8, color: '#374151' },
]

const recentRfqs = [
  { id: 'RFQ-2406-089', part: '鋁合金外殼 A7', material: 'AL6061', qty: 500, status: 'accepted', price: 'NT$ 284,000', time: '2小時前' },
  { id: 'RFQ-2406-088', part: '不鏽鋼連接器', material: 'SUS304', qty: 1200, status: 'quoted', price: 'NT$ 156,000', time: '4小時前' },
  { id: 'RFQ-2406-087', part: '精密齒輪組', material: 'S45C', qty: 300, status: 'pending', price: '—', time: '6小時前' },
  { id: 'RFQ-2406-086', part: '散熱鰭片模組', material: 'AL1060', qty: 2000, status: 'accepted', price: 'NT$ 422,000', time: '昨天' },
  { id: 'RFQ-2406-085', part: '鈦合金醫療件', material: 'Ti-6Al-4V', qty: 80, status: 'rejected', price: 'NT$ 98,000', time: '昨天' },
]

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string; border: string }> = {
    pending:  { label: '待報價', bg: 'rgba(234,179,8,0.1)',   color: '#facc15', border: 'rgba(234,179,8,0.2)' },
    quoted:   { label: '已報價', bg: 'rgba(6,182,212,0.1)',   color: '#06b6d4', border: 'rgba(6,182,212,0.2)' },
    accepted: { label: '已接受', bg: 'rgba(99,102,241,0.1)',  color: '#6366f1', border: 'rgba(99,102,241,0.2)' },
    rejected: { label: '已拒絕', bg: 'rgba(239,68,68,0.1)',   color: '#f87171', border: 'rgba(239,68,68,0.2)' },
  }
  const cfg = map[status] ?? { label: status, bg: '#1f2937', color: '#9ca3af', border: '#374151' }
  return (
    <span style={{
      padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 500,
      background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}`,
    }}>
      {cfg.label}
    </span>
  )
}

// ─── Pure SVG Line Chart ──────────────────────────────────────────────────────

function LineChartSVG() {
  const W = 480, H = 180, PL = 32, PR = 16, PT = 12, PB = 28
  const chartW = W - PL - PR
  const chartH = H - PT - PB
  const maxVal = 35

  const toX = (i: number) => PL + (i / (rfqTrendData.length - 1)) * chartW
  const toY = (v: number) => PT + chartH - (v / maxVal) * chartH

  const makePath = (key: 'rfq' | 'quoted' | 'accepted') =>
    rfqTrendData.map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(i)},${toY(d[key])}`).join(' ')

  const lines = [
    { key: 'rfq' as const,      color: '#6366f1', label: '詢價' },
    { key: 'quoted' as const,   color: '#06b6d4', label: '報價' },
    { key: 'accepted' as const, color: '#8b5cf6', label: '成交' },
  ]

  // Grid Y values
  const gridVals = [0, 10, 20, 30]

  return (
    <div>
      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
        {lines.map(l => (
          <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 20, height: 2, background: l.color, borderRadius: 2 }} />
            <span style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>{l.label}</span>
          </div>
        ))}
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
        {/* Grid lines */}
        {gridVals.map(v => (
          <g key={v}>
            <line
              x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)}
              stroke="#1f2937" strokeWidth={1} strokeDasharray="4 4"
            />
            <text x={PL - 4} y={toY(v) + 4} textAnchor="end" fontSize={10} fill="#4b5563" fontFamily="monospace">
              {v}
            </text>
          </g>
        ))}
        {/* X axis labels */}
        {rfqTrendData.map((d, i) => (
          <text key={i} x={toX(i)} y={H - 4} textAnchor="middle" fontSize={10} fill="#4b5563" fontFamily="monospace">
            {d.month}
          </text>
        ))}
        {/* Lines */}
        {lines.map(l => (
          <g key={l.key}>
            {/* Glow duplicate */}
            <path d={makePath(l.key)} fill="none" stroke={l.color} strokeWidth={4} opacity={0.15} strokeLinecap="round" strokeLinejoin="round" />
            <path d={makePath(l.key)} fill="none" stroke={l.color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
            {rfqTrendData.map((d, i) => (
              <circle key={i} cx={toX(i)} cy={toY(d[l.key])} r={3} fill={l.color} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  )
}

// ─── Pure SVG Donut Chart ─────────────────────────────────────────────────────

function DonutChartSVG() {
  const cx = 80, cy = 80, R = 58, r = 36
  const total = productPieData.reduce((s, d) => s + d.value, 0)
  let angle = -90

  const slices = productPieData.map(d => {
    const deg = (d.value / total) * 360
    const start = angle
    angle += deg
    return { ...d, start, deg }
  })

  const arc = (start: number, deg: number, outerR: number, innerR: number) => {
    const toRad = (a: number) => (a * Math.PI) / 180
    const x1 = cx + outerR * Math.cos(toRad(start))
    const y1 = cy + outerR * Math.sin(toRad(start))
    const x2 = cx + outerR * Math.cos(toRad(start + deg))
    const y2 = cy + outerR * Math.sin(toRad(start + deg))
    const x3 = cx + innerR * Math.cos(toRad(start + deg))
    const y3 = cy + innerR * Math.sin(toRad(start + deg))
    const x4 = cx + innerR * Math.cos(toRad(start))
    const y4 = cy + innerR * Math.sin(toRad(start))
    const large = deg > 180 ? 1 : 0
    return `M${x1},${y1} A${outerR},${outerR},0,${large},1,${x2},${y2} L${x3},${y3} A${innerR},${innerR},0,${large},0,${x4},${y4} Z`
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <svg width={160} height={160} viewBox="0 0 160 160">
        {slices.map((s, i) => (
          <path key={i} d={arc(s.start, s.deg - 1.5, R, r)} fill={s.color} opacity={0.9} />
        ))}
        {/* Center text */}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={11} fill="#6b7280" fontFamily="monospace">本季</text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize={13} fill="#e5e7eb" fontFamily="monospace" fontWeight="bold">佔比</text>
      </svg>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {productPieData.map(item => (
          <div key={item.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: '#9ca3af' }}>{item.name}</span>
            </div>
            <span style={{ fontSize: 11, color: '#d1d5db', fontFamily: 'monospace' }}>{item.value}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, sub, accent, icon,
}: {
  label: string; value: string; sub: string; accent: string; icon: string
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 16,
        padding: 24,
        background: '#1a1a1a',
        border: `1px solid ${hovered ? accent + '55' : '#1f2937'}`,
        boxShadow: hovered ? `0 0 28px 0 ${accent}28` : 'none',
        transition: 'all 0.25s ease',
        cursor: 'default',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <span style={{ fontSize: 24 }}>{icon}</span>
        <span style={{
          fontSize: 11, fontFamily: 'monospace',
          padding: '3px 8px', borderRadius: 8,
          background: accent + '18', color: accent,
        }}>
          ↑ 12.4%
        </span>
      </div>
      <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 4 }}>{label}</p>
      <p style={{
        fontFamily: 'monospace', fontWeight: 700, fontSize: 36,
        color: accent, lineHeight: 1.1, marginBottom: 4,
      }}>
        {value}
      </p>
      <p style={{ color: '#4b5563', fontSize: 12 }}>{sub}</p>
    </div>
  )
}

// ─── Card Wrapper ─────────────────────────────────────────────────────────────

function Card({
  children, glowColor = '#6366f1',
}: {
  children: React.ReactNode; glowColor?: string
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 16,
        padding: 24,
        background: '#1a1a1a',
        border: `1px solid ${hovered ? glowColor + '44' : '#1f2937'}`,
        boxShadow: hovered ? `0 0 24px 0 ${glowColor}18` : 'none',
        transition: 'all 0.25s ease',
      }}
    >
      {children}
    </div>
  )
}

// ─── Top Nav ──────────────────────────────────────────────────────────────────

const navItems = [
  { label: 'Dashboard', active: true },
  { label: 'AI 報價', active: false },
  { label: '詢價管理', active: false },
  { label: '工廠管理', active: false },
  { label: '庫存', active: false },
  { label: '設定', active: false },
]

function TopNavConcept() {
  return (
    <nav style={{
      position: 'sticky', top: 0, zIndex: 40,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '14px 24px',
      background: 'rgba(10,10,10,0.88)',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid #1f2937',
    }}>
      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, color: '#fff', fontSize: 14,
        }}>M</div>
        <span style={{ color: '#fff', fontWeight: 600, fontSize: 14, letterSpacing: '0.02em' }}>
          ManufactureAI
        </span>
        <span style={{
          fontSize: 11, padding: '2px 8px', borderRadius: 999, fontFamily: 'monospace',
          background: 'rgba(99,102,241,0.1)', color: '#6366f1',
          border: '1px solid rgba(99,102,241,0.2)',
        }}>v0.9</span>
      </div>

      {/* Nav Links */}
      <div style={{ display: 'flex', gap: 4 }}>
        {navItems.map(item => (
          <a
            key={item.label}
            href="#"
            onClick={e => e.preventDefault()}
            style={{
              padding: '6px 12px', borderRadius: 8, fontSize: 13, textDecoration: 'none',
              transition: 'all 0.15s',
              ...(item.active
                ? { background: 'rgba(99,102,241,0.12)', color: '#6366f1', border: '1px solid rgba(99,102,241,0.25)' }
                : { color: '#6b7280', border: '1px solid transparent' }
              ),
            }}
          >
            {item.label}
          </a>
        ))}
      </div>

      {/* User */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ textAlign: 'right' }}>
          <p style={{ color: '#e5e7eb', fontSize: 13, fontWeight: 500, margin: 0 }}>Bruce</p>
          <p style={{ color: '#6b7280', fontSize: 11, margin: 0 }}>精工科技</p>
        </div>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 700, fontSize: 13,
        }}>B</div>
      </div>
    </nav>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ConceptDashboard() {
  const [activeTab, setActiveTab] = useState<'week' | 'month' | 'year'>('month')

  return (
    <div style={{ minHeight: '100vh', background: '#0a0a0a', color: '#e5e7eb' }}>
      <TopNavConcept />

      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 28 }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <p style={{ color: '#4b5563', fontSize: 12, marginBottom: 4, fontFamily: 'monospace' }}>
              概念設計預覽 · 2026 年 6 月
            </p>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#fff', margin: 0 }}>
              業務總覽
              <span style={{ marginLeft: 12, fontFamily: 'monospace', fontSize: 13, fontWeight: 400, color: '#06b6d4' }}>
                ● 即時更新
              </span>
            </h1>
          </div>
          <button style={{
            padding: '10px 20px', borderRadius: 12, fontSize: 13, fontWeight: 500,
            background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
            color: '#fff', border: 'none', cursor: 'pointer',
          }}>
            + 新增報價
          </button>
        </div>

        {/* Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          <StatCard label="本月 RFQ 總數" value="31"      sub="較上月 +8 筆"    accent="#6366f1" icon="📋" />
          <StatCard label="報價金額"       value="NT$2.4M" sub="28 筆已報價"     accent="#06b6d4" icon="💰" />
          <StatCard label="成交率"         value="71%"     sub="22 筆已接受"     accent="#8b5cf6" icon="📈" />
        </div>

        {/* Charts Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>

          {/* Line Chart */}
          <Card glowColor="#6366f1">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 600, color: '#fff', margin: 0 }}>RFQ 趨勢分析</h2>
                <p style={{ fontSize: 12, color: '#4b5563', margin: '4px 0 0' }}>詢價 / 報價 / 成交 對比</p>
              </div>
              <div style={{ display: 'flex', gap: 2, padding: 4, borderRadius: 8, background: '#111' }}>
                {(['week', 'month', 'year'] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    style={{
                      padding: '4px 12px', borderRadius: 6, fontSize: 11, fontFamily: 'monospace',
                      border: 'none', cursor: 'pointer', transition: 'all 0.2s',
                      ...(activeTab === t
                        ? { background: '#6366f1', color: '#fff' }
                        : { background: 'transparent', color: '#6b7280' }
                      ),
                    }}
                  >
                    {t === 'week' ? '週' : t === 'month' ? '月' : '年'}
                  </button>
                ))}
              </div>
            </div>
            <LineChartSVG />
          </Card>

          {/* Donut Chart */}
          <Card glowColor="#06b6d4">
            <h2 style={{ fontSize: 15, fontWeight: 600, color: '#fff', margin: '0 0 4px' }}>熱門產品類型</h2>
            <p style={{ fontSize: 12, color: '#4b5563', margin: '0 0 16px' }}>本季佔比分析</p>
            <DonutChartSVG />
          </Card>
        </div>

        {/* Bottom Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          {/* Factory Ranking */}
          <Card glowColor="#8b5cf6">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 600, color: '#fff', margin: 0 }}>工廠表現排行</h2>
                <p style={{ fontSize: 12, color: '#4b5563', margin: '4px 0 0' }}>綜合評分 · 準時交貨 · 訂單數</p>
              </div>
              <span style={{ fontSize: 11, color: '#4b5563', fontFamily: 'monospace' }}>2026 Q2</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {factoryData.map(f => (
                <FactoryRow key={f.rank} f={f} />
              ))}
            </div>
          </Card>

          {/* Recent RFQ */}
          <Card glowColor="#06b6d4">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 600, color: '#fff', margin: 0 }}>最新詢價單</h2>
                <p style={{ fontSize: 12, color: '#4b5563', margin: '4px 0 0' }}>最近 5 筆 · 即時狀態</p>
              </div>
              <button style={{
                fontSize: 11, padding: '4px 10px', borderRadius: 8,
                background: 'rgba(6,182,212,0.1)', color: '#06b6d4',
                border: '1px solid rgba(6,182,212,0.2)', cursor: 'pointer',
              }}>
                查看全部
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentRfqs.map(rfq => (
                <RfqRow key={rfq.id} rfq={rfq} />
              ))}
            </div>
          </Card>
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', paddingBottom: 16 }}>
          <p style={{ fontSize: 11, color: '#374151', fontFamily: 'monospace' }}>
            ⚡ Concept Preview · ManufactureAI v0.9 · Mock Data Only · Session 15
          </p>
        </div>
      </main>
    </div>
  )
}

// ─── Factory Row ──────────────────────────────────────────────────────────────

function FactoryRow({ f }: { f: typeof factoryData[0] }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        borderRadius: 12, padding: '10px 14px',
        background: hovered ? '#161616' : '#111',
        boxShadow: hovered ? '0 0 14px 0 rgba(99,102,241,0.12)' : 'none',
        transition: 'all 0.2s', cursor: 'pointer',
      }}
    >
      <span style={{ fontSize: 18, width: 24, textAlign: 'center', flexShrink: 0 }}>
        {f.badge || <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#4b5563' }}>{f.rank}</span>}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 500, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {f.name}
        </p>
        <p style={{ fontSize: 11, color: '#4b5563', margin: '2px 0 0' }}>
          {f.orders} 筆訂單 · 準時率 {f.onTime}
        </p>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <p style={{
          fontFamily: 'monospace', fontWeight: 700, fontSize: 18, margin: 0,
          color: f.rank <= 3 ? '#6366f1' : '#4b5563',
        }}>
          {f.score}
        </p>
        <div style={{ width: 56, height: 3, borderRadius: 9999, background: '#1f2937', marginTop: 4, marginLeft: 'auto' }}>
          <div style={{
            height: 3, borderRadius: 9999,
            width: `${f.score}%`,
            background: f.rank <= 3 ? 'linear-gradient(90deg, #6366f1, #06b6d4)' : '#374151',
            transition: 'width 0.6s ease',
          }} />
        </div>
      </div>
    </div>
  )
}

// ─── RFQ Row ──────────────────────────────────────────────────────────────────

function RfqRow({ rfq }: { rfq: typeof recentRfqs[0] }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 12, padding: '10px 14px',
        background: hovered ? '#161616' : '#111',
        boxShadow: hovered ? '0 0 14px 0 rgba(6,182,212,0.1)' : 'none',
        transition: 'all 0.2s', cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#4b5563' }}>{rfq.id}</span>
            <StatusBadge status={rfq.status} />
          </div>
          <p style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 500, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {rfq.part}
          </p>
          <p style={{ fontSize: 11, color: '#4b5563', margin: '2px 0 0' }}>
            {rfq.material} · {rfq.qty.toLocaleString()} 件
          </p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{
            fontFamily: 'monospace', fontSize: 13, fontWeight: 600, margin: 0,
            color: rfq.price !== '—' ? '#06b6d4' : '#4b5563',
          }}>
            {rfq.price}
          </p>
          <p style={{ fontSize: 11, color: '#4b5563', margin: '4px 0 0' }}>{rfq.time}</p>
        </div>
      </div>
    </div>
  )
}
