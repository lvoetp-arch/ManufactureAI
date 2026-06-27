"use client";

import Link from "next/link";

const IconBolt = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7">
    <path d="M13 2L4.09 12.26a1 1 0 0 0 .76 1.64H11v8.1a1 1 0 0 0 1.74.67L21.91 11.74a1 1 0 0 0-.76-1.64H15V2.9A1 1 0 0 0 13 2Z" />
  </svg>
);
const IconMail = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="w-7 h-7">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m2 7 10 7 10-7" />
  </svg>
);
const IconCube = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="w-7 h-7">
    <path d="M21 16V8a2 2 0 0 0-1-1.73L13 2.27a2 2 0 0 0-2 0L4 6.27A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.29 7 12 12 20.71 7" />
    <line x1="12" y1="22" x2="12" y2="12" />
  </svg>
);
const IconDoc = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="w-7 h-7">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="16" y2="17" />
  </svg>
);
const IconCheck = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-5 h-5 text-amber-400 shrink-0">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);
const IconX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-5 h-5 text-zinc-600 shrink-0">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const PAIN_POINTS = [
  { emoji: "⏱", title: "報價慢、容易出錯", desc: "人工查詢材料、製程、工時，一張報價單來回半天，客戶等不及，訂單就跑了。" },
  { emoji: "📥", title: "RFQ 信件堆積如山", desc: "每天幾十封詢價 Email，附件格式各異，人工讀取整理耗盡工程師精力。" },
  { emoji: "📂", title: "圖檔看不懂、估價靠猜", desc: "客戶提供 STEP / DXF 但業務看不懂，只能轉給工程師再等回覆，流程卡死。" },
];

const FEATURES = [
  { icon: <IconBolt />, title: "AI 智慧報價", desc: "上傳圖檔或描述需求，AI 秒速分析材料、製程、尺寸公差，自動產生完整報價單。", accent: "from-amber-500/20 to-amber-500/5", border: "border-amber-500/30", text: "text-amber-400" },
  { icon: <IconMail />, title: "Email 自動解析", desc: "連接 Gmail，AI 自動讀取 RFQ 信件與附件，提取規格資訊，一鍵轉為報價任務。", accent: "from-sky-500/20 to-sky-500/5", border: "border-sky-500/30", text: "text-sky-400" },
  { icon: <IconCube />, title: "3D 圖檔分析", desc: "支援 STEP 檔案解析，自動偵測孔位、厚度、幾何特徵，推算加工複雜度與工時。", accent: "from-violet-500/20 to-violet-500/5", border: "border-violet-500/30", text: "text-violet-400" },
  { icon: <IconDoc />, title: "文件自動產生", desc: "報價確認後一鍵輸出繁體中文 PDF 報價單，格式統一，直接寄給客戶。", accent: "from-emerald-500/20 to-emerald-500/5", border: "border-emerald-500/30", text: "text-emerald-400" },
];

const COMPARE = [
  { feature: "AI 自動報價",       us: true,  erp: false, outsource: false },
  { feature: "Gmail RFQ 解析",    us: true,  erp: false, outsource: false },
  { feature: "STEP 3D 圖檔分析",  us: true,  erp: false, outsource: false },
  { feature: "中文 PDF 輸出",     us: true,  erp: true,  outsource: true  },
  { feature: "客戶 / 工廠管理",   us: true,  erp: true,  outsource: false },
  { feature: "即用即付，免 IT",   us: true,  erp: false, outsource: false },
  { feature: "台灣製造業語境",    us: true,  erp: false, outsource: false },
  { feature: "月費 < NT$3,000",   us: true,  erp: false, outsource: false },
];

const PRICING = [
  {
    name: "Free", price: "免費", unit: "", highlight: false,
    features: ["每月 5 次 AI 報價", "Gmail 連接（基本）", "客戶 / 工廠管理", "報價記錄查詢"],
    cta: "立即開始", href: "/register",
  },
  {
    name: "Pro 月繳", price: "NT$2,490", unit: "/ 月", highlight: true,
    features: ["無限 AI 報價", "Gmail 全自動解析", "STEP 3D 圖檔分析", "中文 PDF 報價單", "訂單 & 庫存管理", "優先客服支援"],
    cta: "7 天免費試用", href: "/register?plan=pro",
  },
  {
    name: "Pro 年繳", price: "NT$23,880", unit: "/ 年", highlight: false, badge: "年繳最划算 · 省 NT$6,000",
    features: ["無限 AI 報價", "Gmail 全自動解析", "STEP 3D 圖檔分析", "中文 PDF 報價單", "訂單 & 庫存管理", "優先客服支援", "✦ 鎖定價格，不受漲價影響"],
    cta: "立即年繳訂閱", href: "/register?plan=pro_annual",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 font-sans antialiased">

      {/* NAV */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-zinc-800/60 bg-[#0a0a0a]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight">
            Manufacture<span className="text-amber-400">AI</span>
          </span>
          <div className="flex items-center gap-4">
            <Link href="/pricing" className="text-sm text-zinc-400 hover:text-zinc-100 transition-colors hidden sm:block">定價</Link>
            <Link href="/login"   className="text-sm text-zinc-400 hover:text-zinc-100 transition-colors">登入</Link>
            <Link href="/register" className="px-4 py-2 text-sm font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-black transition-colors">免費試用</Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="pt-40 pb-28 px-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[700px] h-[400px] rounded-full bg-amber-500/8 blur-[120px]" />
        </div>
        <div className="relative max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-8 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Taiwan Manufacturing Intelligence Platform
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold leading-tight tracking-tight mb-6">
            報價從 <span className="text-amber-400">半天</span> 縮短到 <span className="text-amber-400">30 秒</span>
          </h1>
          <p className="text-zinc-400 text-lg sm:text-xl leading-relaxed mb-10 max-w-2xl mx-auto">
            專為台灣製造業貿易商設計的 AI 報價 ERP，自動解析 Email RFQ、分析 3D 圖檔、產生中文報價單，讓業務專注在拿訂單，不是打字。
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/register" className="px-8 py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-base transition-all hover:shadow-[0_0_30px_rgba(245,158,11,0.4)] active:scale-95">
              免費開始使用 →
            </Link>
            <Link href="#features" className="px-8 py-4 rounded-xl border border-zinc-700 hover:border-zinc-500 text-zinc-300 font-semibold text-base transition-colors">
              了解功能
            </Link>
          </div>
          <p className="mt-6 text-xs text-zinc-600">免費版每月 5 次報價 · 無需信用卡 · 即刻可用</p>
        </div>
      </section>

      {/* PAIN POINTS */}
      <section className="py-20 px-6 bg-zinc-900/40">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest text-zinc-500 mb-3">你是否每天都在面對</p>
            <h2 className="text-3xl sm:text-4xl font-bold">傳統報價流程的三大痛點</h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-6">
            {PAIN_POINTS.map((p) => (
              <div key={p.title} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8">
                <div className="text-4xl mb-5">{p.emoji}</div>
                <h3 className="text-lg font-bold mb-3">{p.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest text-zinc-500 mb-3">核心功能</p>
            <h2 className="text-3xl sm:text-4xl font-bold">AI 幫你做掉的每一件事</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {FEATURES.map((f) => (
              <div key={f.title} className={`rounded-2xl border ${f.border} bg-gradient-to-br ${f.accent} p-8 flex gap-5`}>
                <div className={`${f.text} mt-0.5 shrink-0`}>{f.icon}</div>
                <div>
                  <h3 className={`text-lg font-bold mb-2 ${f.text}`}>{f.title}</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPARE */}
      <section className="py-20 px-6 bg-zinc-900/40">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest text-zinc-500 mb-3">為什麼選 ManufactureAI</p>
            <h2 className="text-3xl sm:text-4xl font-bold">和其他方案的差異</h2>
          </div>
          <div className="rounded-2xl border border-zinc-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800">
                  <th className="text-left px-6 py-4 text-zinc-400 font-medium w-1/2">功能</th>
                  <th className="px-4 py-4 text-amber-400 font-bold text-center">ManufactureAI</th>
                  <th className="px-4 py-4 text-zinc-500 font-medium text-center hidden sm:table-cell">傳統 ERP</th>
                  <th className="px-4 py-4 text-zinc-500 font-medium text-center hidden sm:table-cell">IT 外包</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row, i) => (
                  <tr key={row.feature} className={`border-b border-zinc-800/60 ${i % 2 === 0 ? "bg-zinc-900/30" : ""}`}>
                    <td className="px-6 py-3.5 text-zinc-300">{row.feature}</td>
                    <td className="px-4 py-3.5 text-center"><div className="flex justify-center">{row.us ? <IconCheck /> : <IconX />}</div></td>
                    <td className="px-4 py-3.5 text-center hidden sm:table-cell"><div className="flex justify-center">{row.erp ? <IconCheck /> : <IconX />}</div></td>
                    <td className="px-4 py-3.5 text-center hidden sm:table-cell"><div className="flex justify-center">{row.outsource ? <IconCheck /> : <IconX />}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest text-zinc-500 mb-3">定價方案</p>
            <h2 className="text-3xl sm:text-4xl font-bold">從免費開始，按需升級</h2>
            <p className="mt-3 text-zinc-400 text-sm">免費版無需信用卡，Pro 版前 7 天免費試用</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {PRICING.map((plan) => (
              <div key={plan.name} className={`rounded-2xl p-8 flex flex-col gap-6 ${
                plan.highlight
                  ? "border-2 border-amber-500 bg-gradient-to-b from-amber-500/10 to-zinc-900/60 relative"
                  : "border border-zinc-800 bg-zinc-900/60 relative"
              }`}>
                {plan.highlight && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-amber-500 text-black text-xs font-bold whitespace-nowrap">推薦方案</div>
                )}
                {'badge' in plan && plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-emerald-500 text-white text-xs font-bold whitespace-nowrap">{plan.badge}</div>
                )}
                <div>
                  <p className="text-sm text-zinc-400 mb-1">{plan.name}</p>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold">{plan.price}</span>
                    {plan.unit && <span className="text-zinc-500 text-sm">{plan.unit}</span>}
                  </div>
                </div>
                <ul className="flex flex-col gap-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-3 text-sm text-zinc-300"><IconCheck />{f}</li>
                  ))}
                </ul>
                <Link href={plan.href} className={`mt-auto w-full py-3 rounded-xl font-bold text-sm text-center transition-all ${
                  plan.highlight
                    ? "bg-amber-500 hover:bg-amber-400 text-black hover:shadow-[0_0_20px_rgba(245,158,11,0.4)]"
                    : "border border-zinc-700 hover:border-zinc-500 text-zinc-200"
                }`}>
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-24 px-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full bg-amber-500/6 blur-[100px]" />
        </div>
        <div className="relative max-w-2xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">讓 AI 處理報價，你去拿訂單</h2>
          <p className="text-zinc-400 mb-10 text-base leading-relaxed">
            加入已在使用 ManufactureAI 的台灣製造業者，今天就開始免費試用，體驗 AI 驅動的現代報價流程。
          </p>
          <Link href="/register" className="inline-block px-10 py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-base transition-all hover:shadow-[0_0_30px_rgba(245,158,11,0.4)] active:scale-95">
            免費開始使用 →
          </Link>
          <p className="mt-4 text-xs text-zinc-600">5 次免費報價 · 無需信用卡 · 隨時可取消</p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-zinc-800/60 py-10 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-600">
          <span>Manufacture<span className="text-amber-400/80">AI</span> &copy; 2025</span>
          <div className="flex gap-6">
            <Link href="/pricing"  className="hover:text-zinc-400 transition-colors">定價</Link>
            <Link href="/login"    className="hover:text-zinc-400 transition-colors">登入</Link>
            <Link href="/register" className="hover:text-zinc-400 transition-colors">註冊</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
