'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/useAuth'
import { rfqAPI, quoteAPI, stripeAPI } from '@/lib/api'
import AppShell from '@/components/AppShell'
import UpgradeModal from '@/components/UpgradeModal'
import type { RFQItem, StripeStatus } from '@/types'

/* ── Status pill ── */
const STATUS_MAP: Record<string, { label: string; bg: string; color: string }> = {
  pending:  { label: '待報價', bg: 'rgba(245,158,11,0.15)',  color: 'var(--warning)' },
  quoted:   { label: '已報價', bg: 'rgba(124,106,247,0.15)', color: 'var(--primary)' },
  accepted: { label: '已接受', bg: 'rgba(34,197,94,0.12)',   color: 'var(--success)' },
  rejected: { label: '已拒絕', bg: 'rgba(239,68,68,0.12)',   color: 'var(--danger)'  },
  '已報價': { label: '已報價', bg: 'rgba(124,106,247,0.15)', color: 'var(--primary)' },
  '待處理': { label: '待報價', bg: 'rgba(245,158,11,0.15)',  color: 'var(--warning)' },
  '已接受': { label: '已接受', bg: 'rgba(34,197,94,0.12)',   color: 'var(--success)' },
  '已拒絕': { label: '已拒絕', bg: 'rgba(239,68,68,0.12)',   color: 'var(--danger)'  },
}
function StatusPill({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] ?? { label: status, bg: 'rgba(107,107,128,0.15)', color: 'var(--text-sub)' }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20,
      fontSize: 11, fontWeight: 700,
      background: cfg.bg, color: cfg.color,
    }}>
      {cfg.label}
    </span>
  )
}

/* ── Inline styles ── */
const card: React.CSSProperties = {
  background: 'var(--card)',
  border: '1px solid var(--card-border)',
  borderRadius: 12,
}
const cardHeader: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  padding: '16px 20px', borderBottom: '1px solid var(--card-border)',
}
const cardTitle: React.CSSProperties = { fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }
const cardSub: React.CSSProperties = { fontSize: 12, color: 'var(--text-sub)', marginTop: 2 }

const th: React.CSSProperties = {
  textAlign: 'left', padding: '10px 16px', fontSize: 11,
  fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase',
  color: 'var(--text-sub)', borderBottom: '1px solid var(--card-border)',
}
const td: React.CSSProperties = { padding: '11px 16px', fontSize: 13, color: 'var(--text-main)', borderBottom: '1px solid rgba(255,255,255,0.03)' }
const tdSub: React.CSSProperties = { ...td, color: 'var(--text-sub)' }
const tdNum: React.CSSProperties = { ...td, fontWeight: 700, color: 'var(--number)' }

const btnPrimary: React.CSSProperties = {
  background: 'var(--primary)', color: '#fff', border: 'none',
  borderRadius: 8, padding: '7px 16px', fontSize: 13, fontWeight: 600,
  cursor: 'pointer', textDecoration: 'none', display: 'inline-block',
}
const btnGhost: React.CSSProperties = {
  background: 'var(--card)', color: 'var(--text-main)',
  border: '1px solid var(--card-border)',
  borderRadius: 8, padding: '7px 16px', fontSize: 13, fontWeight: 600,
  cursor: 'pointer', textDecoration: 'none', display: 'inline-block',
}

/* ── RFQ Trend SVG ── */
function TrendChart() {
  return (
    <div style={{ padding: '16px 20px 10px' }}>
      <svg viewBox="0 0 540 150" width="100%" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c6af7" stopOpacity={0.35}/>
            <stop offset="100%" stopColor="#7c6af7" stopOpacity={0}/>
          </linearGradient>
          <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4ecdc4" stopOpacity={0.25}/>
            <stop offset="100%" stopColor="#4ecdc4" stopOpacity={0}/>
          </linearGradient>
        </defs>
        {[0, 37, 75, 113].map(y => (
          <line key={y} x1="0" y1={y} x2="540" y2={y} stroke="rgba(255,255,255,0.04)" />
        ))}
        <path d="M0,110 L49,95 L98,85 L147,75 L196,63 L245,50 L294,55 L343,40 L392,26 L441,36 L490,20 L540,10 L540,150 L0,150Z" fill="url(#g1)"/>
        <path d="M0,128 L49,118 L98,110 L147,102 L196,92 L245,87 L294,82 L343,78 L392,68 L441,73 L490,58 L540,48 L540,150 L0,150Z" fill="url(#g2)"/>
        <polyline points="0,110 49,95 98,85 147,75 196,63 245,50 294,55 343,40 392,26 441,36 490,20 540,10"
          fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"/>
        <polyline points="0,128 49,118 98,110 147,102 196,92 245,87 294,82 343,78 392,68 441,73 490,58 540,48"
          fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5,3" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx={540} cy={10} r={4} fill="var(--primary)"/>
        <circle cx={540} cy={48} r={4} fill="var(--accent)"/>
        {['7月','8月','9月','10月','11月','12月','1月','2月','3月','4月','5月','6月'].map((m, i) => (
          <text key={m} x={i * 49} y={148} fill="#6b6b80" fontSize={9} fontFamily="sans-serif">{m}</text>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 20, marginTop: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-sub)' }}>
          <div style={{ width: 18, height: 2, background: 'var(--primary)', borderRadius: 2 }}/>詢價件數
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-sub)' }}>
          <div style={{ width: 18, height: 1, borderTop: '2px dashed var(--accent)' }}/>成交件數
        </div>
      </div>
    </div>
  )
}

/* ── Donut Chart ── */
function DonutChart() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '16px 20px' }}>
      <svg width={120} height={120} viewBox="0 0 120 120" style={{ flexShrink: 0 }}>
        <circle cx={60} cy={60} r={46} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={22}/>
        <circle cx={60} cy={60} r={46} fill="none" stroke="var(--primary)" strokeWidth={22}
          strokeDasharray="101 188" strokeDashoffset={0} transform="rotate(-90 60 60)"/>
        <circle cx={60} cy={60} r={46} fill="none" stroke="var(--accent)" strokeWidth={22}
          strokeDasharray="78 211" strokeDashoffset="-101" transform="rotate(-90 60 60)"/>
        <circle cx={60} cy={60} r={46} fill="none" stroke="var(--warning)" strokeWidth={22}
          strokeDasharray="58 231" strokeDashoffset="-179" transform="rotate(-90 60 60)"/>
        <circle cx={60} cy={60} r={46} fill="none" stroke="var(--text-sub)" strokeWidth={22}
          strokeDasharray="52 237" strokeDashoffset="-237" transform="rotate(-90 60 60)"/>
        <text x={60} y={57} textAnchor="middle" fill="var(--text-main)" fontSize={15} fontWeight={700} fontFamily="sans-serif">127</text>
        <text x={60} y={71} textAnchor="middle" fill="var(--text-sub)" fontSize={9} fontFamily="sans-serif">件詢價</text>
      </svg>
      <div style={{ flex: 1 }}>
        {[
          { color: 'var(--primary)', label: 'CNC零件', pct: '35%' },
          { color: 'var(--accent)',  label: '鈑金件',  pct: '27%' },
          { color: 'var(--warning)', label: '塑料件',  pct: '20%' },
          { color: 'var(--text-sub)',label: '其他',    pct: '18%' },
        ].map(({ color, label, pct }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9, fontSize: 12 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }}/>
            <span style={{ flex: 1, color: 'var(--text-main)' }}>{label}</span>
            <span style={{ fontWeight: 600, color: 'var(--number)' }}>{pct}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Factory Rank ── */
const FACTORIES = [
  { rank: 1, name: '精密科技股份', sub: 'CNC · 台中 · 92% 準時', score: 98, highlight: true },
  { rank: 2, name: '億隆金屬',     sub: '鈑金 · 新北 · 89% 準時', score: 94 },
  { rank: 3, name: '騰飛塑膠',     sub: '射出 · 桃園 · 85% 準時', score: 89 },
  { rank: 4, name: '台南特殊機件', sub: '精密 · 台南 · 88% 準時', score: 87 },
  { rank: 5, name: '新益電子零件', sub: 'PCB · 高雄 · 82% 準時',  score: 83 },
]

/* ═══════════════════════════════════════════════════
   Main Component
═══════════════════════════════════════════════════ */
export default function DashboardPage() {
  const { user, loading } = useAuth()
  const [rfqs, setRfqs] = useState<RFQItem[]>([])
  const [rfqLoading, setRfqLoading] = useState(true)
  const [rfqError, setRfqError] = useState('')
  const [selected, setSelected] = useState<RFQItem | null>(null)
  const [quoteDetail, setQuoteDetail] = useState<{ id?: string; ai_output: string; unit_price: number; total_price: number } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)
  const [planStatus, setPlanStatus] = useState<StripeStatus | null>(null)
  const [showUpgrade, setShowUpgrade] = useState(false)

  async function openModal(rfq: RFQItem) {
    setSelected(rfq)
    setQuoteDetail(null)
    setDetailLoading(true)
    try {
      const q = await rfqAPI.getQuote(rfq.id)
      setQuoteDetail(q)
    } catch {
      setQuoteDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  function closeModal() { setSelected(null); setQuoteDetail(null) }

  useEffect(() => {
    if (!user) return
    rfqAPI.list().then(setRfqs).catch(() => setRfqError('無法載入 RFQ 清單')).finally(() => setRfqLoading(false))
    stripeAPI.getStatus().then(setPlanStatus).catch(() => {})
  }, [user])

  const thisMonthCount = rfqs.filter(r => {
    const d = new Date(r.created_at), now = new Date()
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  }).length

  const acceptedCount = rfqs.filter(r => r.status === 'accepted' || r.status === '已接受').length
  const recentRfqs = rfqs.slice(0, 5)
  const getName = (rfq: RFQItem) => rfq.product_name || rfq.part_name || '—'
  const getProcess = (rfq: RFQItem) => rfq.processes || rfq.process || '—'

  const usedPct = planStatus ? Math.min(100, (planStatus.used / (planStatus.limit ?? 5)) * 100) : 0
  const nearLimit = planStatus && !planStatus.is_pro && planStatus.used >= (planStatus.limit ?? 5) * 0.8 && planStatus.used < (planStatus.limit ?? 5)
  const atLimit   = planStatus && !planStatus.is_pro && planStatus.used >= (planStatus.limit ?? 5)

  if (loading) {
    return (
      <AppShell>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: '100vh' }}>
          <span className="spinner" style={{ color: 'var(--text-sub)' }} />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      {showUpgrade && planStatus && (
        <UpgradeModal used={planStatus.used} limit={planStatus.limit ?? 5} onClose={() => setShowUpgrade(false)} />
      )}

      {/* ── Topbar ── */}
      <div style={{
        height: 56, borderBottom: '1px solid var(--card-border)',
        display: 'flex', alignItems: 'center', padding: '0 24px', gap: 16,
        background: 'var(--topbar-bg)', position: 'sticky', top: 0, zIndex: 50,
        backdropFilter: 'blur(20px)',
      }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-main)' }}>總覽 Dashboard</div>
        <div style={{ flex: 1 }} />
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'var(--card)', border: '1px solid var(--card-border)',
          borderRadius: 8, padding: '6px 12px', color: 'var(--text-sub)', fontSize: 13,
        }}>
          🔍 <span>搜尋訂單、客戶、料號…</span>
        </div>
        <Link href="/quote" style={btnPrimary}>＋ 新增報價</Link>
      </div>

      {/* ── Content ── */}
      <div style={{ padding: 24, flex: 1 }}>

        {/* ── Stat Cards ── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 16, marginBottom: 24,
        }}>
          {/* 本月 RFQ */}
          <div style={card}>
            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary)', display: 'inline-block' }}/>
                本月 RFQ
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--number)', letterSpacing: '-1px' }}>
                {thisMonthCount}<span style={{ fontSize: 14, color: 'var(--text-sub)', marginLeft: 4, fontWeight: 400 }}>件</span>
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-sub)' }}>共 {rfqs.length} 筆記錄</div>
            </div>
          </div>

          {/* 報價金額（靜態示範） */}
          <div style={card}>
            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }}/>
                報價金額
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--number)', letterSpacing: '-1px' }}>
                NT$<span style={{ fontSize: 24 }}>4.8M</span>
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--success)' }}>▲ 11% vs 上月</div>
            </div>
          </div>

          {/* 成交率 */}
          <div style={card}>
            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }}/>
                已接受
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--number)', letterSpacing: '-1px' }}>
                {acceptedCount}<span style={{ fontSize: 14, color: 'var(--text-sub)', marginLeft: 4, fontWeight: 400 }}>筆</span>
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-sub)' }}>成交記錄</div>
            </div>
          </div>

          {/* 方案 */}
          <div style={card}>
            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--warning)', display: 'inline-block' }}/>
                方案
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--number)', marginBottom: 6 }}>
                {planStatus?.is_pro ? 'Pro ⭐' : '免費版'}
              </div>
              {planStatus && !planStatus.is_pro && (
                <>
                  <div style={{ fontSize: 12, color: 'var(--text-sub)' }}>
                    本月已用 <span style={{ color: atLimit ? 'var(--danger)' : 'var(--text-main)', fontWeight: 700 }}>{planStatus.used}</span> / {planStatus.limit} 次
                  </div>
                  <div style={{ height: 4, background: 'var(--card-border)', borderRadius: 2, overflow: 'hidden', marginTop: 8 }}>
                    <div style={{
                      height: '100%', borderRadius: 2, transition: 'width 0.3s',
                      width: `${usedPct}%`,
                      background: atLimit ? 'var(--danger)' : usedPct >= 80 ? 'var(--warning)' : 'var(--success)',
                    }}/>
                  </div>
                  {atLimit ? (
                    <button onClick={() => setShowUpgrade(true)} style={{ marginTop: 8, fontSize: 12, color: 'var(--primary)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                      升級 Pro →
                    </button>
                  ) : (
                    <div style={{ fontSize: 11, color: 'var(--text-sub)', marginTop: 6 }}>剩餘 {planStatus.remaining} 次</div>
                  )}
                </>
              )}
              {planStatus?.is_pro && <div style={{ fontSize: 12, color: 'var(--text-sub)' }}>AI 報價無限次數</div>}
            </div>
          </div>
        </div>

        {/* ── Charts Row ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 24 }}>
          {/* Trend */}
          <div style={card}>
            <div style={cardHeader}>
              <div>
                <div style={cardTitle}>RFQ 趨勢</div>
                <div style={cardSub}>近 12 個月</div>
              </div>
            </div>
            <TrendChart />
          </div>

          {/* Donut */}
          <div style={card}>
            <div style={cardHeader}>
              <div>
                <div style={cardTitle}>熱門產品</div>
                <div style={cardSub}>本季詢價分佈</div>
              </div>
            </div>
            <DonutChart />
          </div>
        </div>

        {/* ── Near Limit Banner ── */}
        {nearLimit && (
          <div style={{
            background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.25)',
            borderRadius: 12, padding: '12px 18px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginBottom: 24, fontSize: 13, color: 'var(--warning)',
          }}>
            <span>⚠️ 本月 AI 報價剩餘 <strong>{planStatus!.remaining}</strong> 次，升級 Pro 享無限次數</span>
            <button onClick={() => setShowUpgrade(true)} style={{
              fontSize: 12, fontWeight: 700, color: 'var(--warning)',
              border: '1px solid rgba(245,158,11,0.3)', borderRadius: 8,
              padding: '4px 12px', background: 'none', cursor: 'pointer',
            }}>升級 →</button>
          </div>
        )}

        {/* ── Bottom Grid: Factory Rank + Recent RFQ ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          {/* Factory Rank */}
          <div style={card}>
            <div style={cardHeader}>
              <div style={cardTitle}>工廠表現排行 Top 5</div>
              <Link href="/factories" style={btnGhost}>查看全部</Link>
            </div>
            <div style={{ padding: '8px 20px 16px' }}>
              {FACTORIES.map(({ rank, name, sub, score, highlight }) => (
                <div key={rank} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
                  borderBottom: rank < 5 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                }}>
                  <div style={{
                    width: 24, height: 24, borderRadius: 6,
                    background: highlight ? 'rgba(167,139,250,0.2)' : 'var(--primary-dim)',
                    color: highlight ? '#a78bfa' : 'var(--primary)',
                    fontSize: 11, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>{rank}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>{name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-sub)' }}>{sub}</div>
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--number)' }}>
                    {score}<span style={{ fontSize: 10, color: 'var(--text-sub)' }}>/100</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent RFQ */}
          <div style={card}>
            <div style={cardHeader}>
              <div>
                <div style={cardTitle}>最近詢價單</div>
                <div style={cardSub}>顯示最近 5 筆，點擊查看詳情</div>
              </div>
              <Link href="/quote" style={btnPrimary}>＋ 新增</Link>
            </div>

            {rfqLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 0' }}>
                <span className="spinner" style={{ color: 'var(--text-sub)' }} />
              </div>
            ) : rfqError ? (
              <div style={{ margin: 16, padding: '12px 16px', background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 10, fontSize: 13, color: 'var(--danger)' }}>
                {rfqError}
              </div>
            ) : recentRfqs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-sub)' }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>📭</div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>還沒有詢價記錄</div>
                <div style={{ fontSize: 13 }}>前往 <Link href="/quote" style={{ color: 'var(--primary)' }}>AI 報價</Link> 建立第一筆</div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['零件名稱', '材料', '數量', '單件', '狀態'].map(h => (
                        <th key={h} style={th}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {recentRfqs.map(rfq => (
                      <tr key={rfq.id} onClick={() => openModal(rfq)}
                        style={{ cursor: 'pointer', transition: 'background 0.1s' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--primary-dim)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <td style={td}>{getName(rfq)}</td>
                        <td style={tdSub}>{rfq.material || '—'}</td>
                        <td style={tdSub}>{rfq.quantity != null ? rfq.quantity.toLocaleString() : '—'}</td>
                        <td style={tdNum}>{rfq.unit_price ? `NT$${rfq.unit_price.toLocaleString()}` : '—'}</td>
                        <td style={{ ...tdSub, paddingTop: 8, paddingBottom: 8 }}>
                          <StatusPill status={rfq.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* ── Detail Modal ── */}
      {selected && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)', zIndex: 200,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        }} onClick={closeModal}>
          <div style={{
            background: 'var(--card-solid, #18181f)', border: '1px solid var(--card-border)',
            borderRadius: 16, padding: 28, width: '100%', maxWidth: 520,
            maxHeight: '90vh', overflowY: 'auto', color: 'var(--text-main)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>{getName(selected)}</h2>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--text-sub)' }}>✕</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              {[{ label: '材質', value: selected.material || '—' }, { label: '數量', value: `${selected.quantity != null ? selected.quantity.toLocaleString() : '—'} 件` }].map(({ label, value }) => (
                <div key={label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid var(--card-border)', borderRadius: 10, padding: '12px 14px' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 4 }}>{label}</div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>

            {(selected.unit_price || selected.total_price) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                {selected.unit_price && (
                  <div style={{ background: 'var(--primary-dim)', border: '1px solid rgba(124,106,247,0.2)', borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 4 }}>單件成本</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--number)' }}>NT$ {selected.unit_price.toLocaleString()}</div>
                  </div>
                )}
                {selected.total_price && (
                  <div style={{ background: 'var(--primary-dim)', border: '1px solid rgba(124,106,247,0.2)', borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 4 }}>總生產成本</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--number)' }}>NT$ {selected.total_price.toLocaleString()}</div>
                  </div>
                )}
              </div>
            )}

            {detailLoading && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 0', gap: 8 }}>
                <span className="spinner" style={{ color: 'var(--text-sub)' }} />
                <span style={{ fontSize: 13, color: 'var(--text-sub)' }}>載入 AI 分析中…</span>
              </div>
            )}

            {quoteDetail && (() => {
              let ai: Record<string, string> = {}
              try { ai = JSON.parse(quoteDetail.ai_output) } catch { ai = { quote_range: quoteDetail.ai_output } }
              const renderMd = (text: string) => ({
                __html: text.trim()
                  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                  .replace(/^\* /gm, '')
                  .replace(/\n/g, '<br/>')
              })
              return (
                <div style={{ borderTop: '1px solid var(--card-border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {ai.quote_range && (
                    <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid var(--card-border)', borderRadius: 10, padding: '12px 14px' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-sub)', marginBottom: 6 }}>📊 報價建議範圍</div>
                      <div style={{ fontSize: 12, color: 'var(--text-main)', lineHeight: 1.7 }} dangerouslySetInnerHTML={renderMd(ai.quote_range)} />
                    </div>
                  )}
                  {ai.process_risk && (
                    <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.15)', borderRadius: 10, padding: '12px 14px' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>⚠️ 製程風險</div>
                      <div style={{ fontSize: 12, color: 'var(--text-main)', lineHeight: 1.7 }} dangerouslySetInnerHTML={renderMd(ai.process_risk)} />
                    </div>
                  )}
                  {ai.suggestions && (
                    <div style={{ background: 'var(--accent-dim)', border: '1px solid rgba(78,205,196,0.2)', borderRadius: 10, padding: '12px 14px' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 6 }}>💡 建議注意事項</div>
                      <div style={{ fontSize: 12, color: 'var(--text-main)', lineHeight: 1.7 }} dangerouslySetInnerHTML={renderMd(ai.suggestions)} />
                    </div>
                  )}
                </div>
              )
            })()}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--card-border)' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 4 }}>狀態</div>
                <StatusPill status={selected.status} />
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 4 }}>建立日期</div>
                <div style={{ fontSize: 13, color: 'var(--text-sub)' }}>{new Date(selected.created_at).toLocaleDateString('zh-TW')}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              {quoteDetail?.id && (
                <button onClick={async () => {
                  setPdfLoading(true)
                  try { await quoteAPI.downloadPDF(quoteDetail.id!) }
                  catch { alert('PDF 下載失敗') }
                  finally { setPdfLoading(false) }
                }} disabled={pdfLoading}
                  style={{ ...btnGhost, flex: 1, textAlign: 'center', padding: '10px 0' }}>
                  {pdfLoading ? '產生中…' : '↓ 下載報價單 PDF'}
                </button>
              )}
              <Link href="/quote" onClick={closeModal} style={{ ...btnPrimary, flex: 1, textAlign: 'center', padding: '10px 0' }}>
                重新報價
              </Link>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
