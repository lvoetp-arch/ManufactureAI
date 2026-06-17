# ManufactureAI — Frontend (Session 05)

## 技術棧
- **Next.js 14** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **API**: 呼叫本機 FastAPI 後端 `http://localhost:8000`

---

## 目錄結構

```
frontend/
├── .env.local                # 環境變數
├── next.config.js            # Next.js 設定（含 API rewrites）
├── tailwind.config.ts
├── tsconfig.json
├── package.json
└── src/
    ├── app/
    │   ├── layout.tsx        # Root layout
    │   ├── globals.css       # Tailwind + 自訂 CSS
    │   ├── page.tsx          # / → 自動跳轉
    │   ├── login/page.tsx    # /login
    │   ├── register/page.tsx # /register
    │   ├── dashboard/page.tsx# /dashboard（受保護）
    │   └── quote/page.tsx    # /quote（AI 報價，受保護）
    ├── components/
    │   └── TopNav.tsx        # 頂部導覽列
    ├── lib/
    │   ├── api.ts            # 所有 API 呼叫封裝
    │   └── useAuth.ts        # Auth guard hook
    └── types/
        └── index.ts          # TypeScript 型別定義
```

---

## 首次安裝

```bash
# 1. 進入 frontend 目錄
cd D:\AI專案\ManufactureAI\frontend

# 2. 安裝依賴
npm install

# 3. 啟動開發伺服器（確保 backend 在 localhost:8000 運行）
npm run dev
```

開啟 http://localhost:3000 即可看到登入頁面。

---

## API 對應表

| 前端呼叫 | 後端端點 |
|---------|---------|
| `authAPI.register()` | `POST /auth/register` |
| `authAPI.login()` | `POST /auth/login` (form data) |
| `authAPI.me()` | `GET /auth/me` |
| `optionsAPI.getAll()` | `GET /api/options` |
| `quoteAPI.generate()` | `POST /api/quote` |
| `rfqAPI.list()` | `GET /api/rfq` |

---

## Token 機制
- 登入/註冊成功 → `access_token` 存入 `localStorage`
- 受保護頁面（dashboard, quote）使用 `useAuth()` hook 檢查
- 未登入 → 自動跳轉 `/login`
- 每個 API 請求帶 `Authorization: Bearer <token>` header

---

## 注意事項

### next.config.js rewrites
開發環境下，`/api/*` 和 `/auth/*` 都會被 proxy 到 `http://localhost:8000`，
因此不會有 CORS 問題。

### FastAPI login endpoint
FastAPI OAuth2 標準要求 `application/x-www-form-urlencoded`，
且欄位名稱為 `username`（不是 `email`）。
`api.ts` 的 `authAPI.login()` 已處理好這個差異。

### 選項 fallback
`/api/options` 如果失敗，`/quote` 頁面會 fallback 到內建的中文選項，
確保用戶能繼續使用。

---

## Commit 指令

```bash
cd D:\AI專案\ManufactureAI
git add frontend/
git commit -m "feat: Session 05 — Next.js 14 frontend with auth + AI quote page"
```
