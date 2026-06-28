import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ManufactureAI — 台灣製造業 AI 報價 ERP 平台",
  description:
    "專為台灣製造業貿易商設計的 AI 報價系統。自動解析 Gmail RFQ、分析 STEP 3D 圖檔、產生中文 PDF 報價單。免費開始，5 分鐘上線。",
  keywords: [
    "製造業報價系統", "AI 報價", "ERP 台灣", "RFQ 管理",
    "零件報價", "CNC 報價", "製造業 ERP", "自動報價",
    "台灣製造", "ManufactureAI"
  ],
  authors: [{ name: "ManufactureAI" }],
  creator: "ManufactureAI",
  metadataBase: new URL("https://app.akashicnavi.com"),
  alternates: {
    canonical: "/landing",
  },
  openGraph: {
    title: "ManufactureAI — 報價從半天縮短到 30 秒",
    description:
      "AI 驅動的製造業報價 ERP，Email 自動解析、3D 圖檔分析、中文 PDF 輸出。專為台灣製造業貿易商設計。",
    url: "https://app.akashicnavi.com/landing",
    siteName: "ManufactureAI",
    images: [
      {
        url: "https://app.akashicnavi.com/og-image.png",
        width: 1200,
        height: 630,
        alt: "ManufactureAI — AI 報價 ERP for Taiwan Manufacturing",
      },
    ],
    locale: "zh_TW",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ManufactureAI — 台灣製造業 AI 報價 ERP",
    description: "報價從半天縮短到 30 秒。Email 自動解析、STEP 3D 分析、中文 PDF 輸出。",
    images: ["https://app.akashicnavi.com/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
