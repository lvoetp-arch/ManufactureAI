-- Session 18: payment_orders table（藍新金流訂單記錄）
-- Run in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.payment_orders (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    order_no   text NOT NULL UNIQUE,       -- MAI + plan + ts + uid4，藍新 MerchantOrderNo
    plan       text NOT NULL DEFAULT 'monthly',  -- 'monthly' | 'annual'
    amount     integer NOT NULL,           -- NT$ 整數
    status     text NOT NULL DEFAULT 'pending',  -- pending / success / failed
    gateway    text NOT NULL DEFAULT 'newebpay',
    trade_no   text,                       -- 藍新回傳的 TradeNo
    paid_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_orders_user_id_idx ON public.payment_orders (user_id);
CREATE INDEX IF NOT EXISTS payment_orders_order_no_idx ON public.payment_orders (order_no);

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
-- service_role bypasses RLS，無需建公開 policy

-- Verify
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'payment_orders'
ORDER BY ordinal_position;
