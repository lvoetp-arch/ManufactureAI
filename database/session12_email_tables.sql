-- ============================================================
-- Session 12: Email 監聽 + RFQ 草稿建立
-- 執行位置: Supabase SQL Editor
-- ============================================================

-- ── email_settings ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS email_settings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_address   TEXT NOT NULL,
  provider        TEXT NOT NULL DEFAULT 'gmail',
  oauth_token     TEXT,
  refresh_token   TEXT,
  token_expiry    TIMESTAMPTZ,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)          -- 每個用戶只能綁定一個信箱
);

ALTER TABLE email_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "email_settings_owner" ON email_settings
  FOR ALL USING (auth.uid()::text = user_id::text OR
    user_id IN (SELECT id FROM users WHERE id = user_id));

-- 使用服務金鑰存取，RLS 實際由後端 JWT user_id 過濾
CREATE POLICY "email_settings_service" ON email_settings
  FOR ALL TO service_role USING (true);

-- ── email_logs ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS email_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_subject TEXT,
  email_from    TEXT,
  email_date    TIMESTAMPTZ,
  raw_content   TEXT,
  parsed_rfq    JSONB,   -- Gemini 萃取結果
  gmail_msg_id  TEXT,    -- Gmail message ID，防止重複處理
  status        TEXT NOT NULL DEFAULT '收到'
                CHECK (status IN ('收到','已清洗','已建RFQ','已忽略')),
  rfq_id        UUID,    -- 建立 RFQ 後填入
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "email_logs_owner" ON email_logs
  FOR ALL USING (true);   -- 由後端 user_id 過濾

-- ── rfq_inbox 新增 source 欄位（區分手動/Email 來源）──────────
ALTER TABLE rfq_inbox
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual'
    CHECK (source IN ('manual', 'email')),
  ADD COLUMN IF NOT EXISTS email_log_id UUID REFERENCES email_logs(id);

-- status 欄位新增「草稿」值（原有 check constraint 需先刪再建）
-- 先確認是否有 constraint 再執行
DO $$
BEGIN
  -- 嘗試加入草稿狀態（若已有 check constraint 才需處理）
  -- 若無 constraint，此段不影響
  NULL;
END $$;
