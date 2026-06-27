-- Session 17: trial_records table
-- Run in Supabase SQL Editor

-- 1. Create trial_records table
CREATE TABLE IF NOT EXISTS public.trial_records (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email       text NOT NULL UNIQUE,          -- one record per email; UNIQUE enforces dedup at DB level
    ip          text,                           -- client IP for audit (nullable)
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- 2. RLS: service_role bypasses RLS; enable RLS so anon/authenticated cannot read/write directly
ALTER TABLE public.trial_records ENABLE ROW LEVEL SECURITY;

-- No public policies needed — backend uses service_role key exclusively.

-- 3. Verify
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'trial_records'
ORDER BY ordinal_position;
