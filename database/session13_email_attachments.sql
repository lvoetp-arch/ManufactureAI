-- ============================================================
-- Session 13: Email 附件支援
-- Supabase SQL Editor 執行此整份檔案
-- ============================================================


-- ── 1. email_logs 新增 attachments 欄位 ─────────────────────

ALTER TABLE email_logs
  ADD COLUMN IF NOT EXISTS attachments jsonb DEFAULT '[]'::jsonb;

COMMENT ON COLUMN email_logs.attachments IS
  '附件列表，格式：[{"filename":"part.jpg","type":"image","size":12345,"url":"https://...","analysis":{...}}]';


-- ── 2. Supabase Storage bucket + RLS ────────────────────────
-- Storage bucket 本身需在 Dashboard > Storage 手動建立：
--   bucket name : email-attachments
--   Public      : 關閉（signed URL 存取）
--
-- bucket 建好後，回到 SQL Editor 執行下面這段 RLS policy：

-- 允許已登入使用者上傳自己的附件
INSERT INTO storage.policies (name, bucket_id, operation, definition)
VALUES (
  'email-attachments: users can upload own files',
  'email-attachments',
  'INSERT',
  'auth.uid()::text = (storage.foldername(name))[1]'
)
ON CONFLICT DO NOTHING;

-- 允許已登入使用者讀取自己的附件
INSERT INTO storage.policies (name, bucket_id, operation, definition)
VALUES (
  'email-attachments: users can read own files',
  'email-attachments',
  'SELECT',
  'auth.uid()::text = (storage.foldername(name))[1]'
)
ON CONFLICT DO NOTHING;


-- ── 3. 驗證 ──────────────────────────────────────────────────

-- 確認 attachments 欄位已建立
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'email_logs'
  AND column_name = 'attachments';

-- 確認 storage policy 已建立
SELECT name, bucket_id, operation, definition
FROM storage.policies
WHERE bucket_id = 'email-attachments';
