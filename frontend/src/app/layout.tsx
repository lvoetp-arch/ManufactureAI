import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'ManufactureAI — AI 智能報價系統',
  description: '製造業 AI 報價平台，秒速生成精準報價',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-TW">
      <head>
        {/* 在 hydration 前先套用 theme，避免閃白 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {
    var t = localStorage.getItem('mai-theme');
    if (t && t !== 'dark') {
      document.documentElement.setAttribute('data-theme', t);
    }
  } catch(e) {}
})();
`,
          }}
        />
      </head>
      <body className={inter.className}>{children}</body>
    </html>
  )
}
