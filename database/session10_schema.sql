-- ============================================================
-- Session 10: 採購單明細 + 庫存異動補欄位
-- 在 Supabase SQL Editor 執行此檔
-- ============================================================

-- 1. purchase_order_items — 採購單明細（Session 09 遺漏）
CREATE TABLE IF NOT EXISTS purchase_order_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id       UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id  UUID NOT NULL REFERENCES products(id),
  qty         INTEGER NOT NULL DEFAULT 1,
  unit_price  NUMERIC(12,2) NOT NULL
);

ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "purchase_order_items_user" ON purchase_order_items
  USING (
    po_id IN (
      SELECT id FROM purchase_orders WHERE user_id = auth.uid()
    )
  );

-- 2. inventory_logs 補 user_id + ref_id（後端 router 需要）
ALTER TABLE inventory_logs
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS ref_id  UUID;  -- 關聯採購單或銷售訂單 id
