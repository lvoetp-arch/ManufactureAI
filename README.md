# ManufactureAI — AI 智能報價與製造管理

Next.js 14 / React 18 前端，FastAPI 後端，Supabase 資料庫與 Storage，Gemini AI。
目前部署設定使用 Netlify（前端）與 Railway（後端）。

## 本機啟動

後端建議使用 Python 3.11（見 backend/runtime.txt）：

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# 填入實際設定後啟動
uvicorn main:app --reload --port 8000
```

Windows PowerShell 的虛擬環境啟用指令為 `.venv\Scripts\Activate.ps1`。
後端必要設定：

- `SUPABASE_URL`：專案 URL，例如 https://lljrurygaxfwupnqsdml.supabase.co
- `SUPABASE_KEY`：後端使用的 Supabase service_role key，僅放後端密鑰設定。
- `SECRET_KEY`：JWT 簽章密鑰；既有部署恢復時保留原值，否則既有登入憑證失效。
- `GEMINI_API_KEY`：AI 報價與郵件解析需要。

前端（另一個終端，Node.js 20）：

```sh
cd frontend
npm ci
# .env.local 內設定 NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

開啟 http://localhost:3000。登入由 FastAPI 的 `/auth/login` 處理，使用資料庫的 `users` 資料表，並非 Supabase Auth。

## 恢復正式部署

1. 在 Supabase Dashboard 確認原專案運行中；如已暫停，先恢復。保留既有資料。
2. Railway 後端 Root Directory 設為 `backend`，使用該目錄的 railway.json。設定上述密鑰、`APP_ENV=production`、`DEBUG=False`，並讓平台供應 `PORT`。
3. 設定 `ALLOWED_ORIGINS=https://app.akashicnavi.com` 與 `FRONTEND_URL=https://app.akashicnavi.com`。若仍需測試網址，將它追加到 ALLOWED_ORIGINS，以逗號分隔。
4. 驗證後端 `/health` 回傳 200；此端點只確認程式已啟動，不檢查資料庫連線。
5. Netlify Base Directory 設為 `frontend`，使用該目錄的 netlify.toml。設定 `NEXT_PUBLIC_API_URL` 為實際 HTTPS 後端網址（不要填 Supabase URL），再重新建置。此變數會在建置時寫入前端。
6. 使用既有測試帳號驗證登入、dashboard、報價單明細與編輯，再測試 AI 報價。不要用正式資料做刪除測試。

## 郵件、金流與資料庫

Gmail 需額外設定 GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET、GOOGLE_REDIRECT_URI，並在 Google OAuth 設定登錄相同 callback URL。Stripe / 藍新金流的設定見 backend/app/core/config.py；恢復核心功能後再個別驗證付款與 webhook。

`database/` 與 `backend/migrations/` 只有部分增量 SQL，**並不包含完整建庫腳本**。不要用這些檔案覆蓋既有資料庫，也不要直接全部重跑。先比對實際 schema、備份並確認缺少的欄位。報價單記錄需要 quotes 資料表與 locked、final_unit_price、final_total_price、notes 等欄位。

## 驗證

```sh
cd frontend
npm run build
```

字型由 @fontsource-variable/inter 隨前端安裝，建置不需連線 Google Fonts。後端 API 文件在 `/docs`；報價單明細 GET 與編輯 PATCH 的路徑為 `/api/quotes/{quote_id}`，PDF 為 `/api/quotes/{quote_id}/pdf`。
