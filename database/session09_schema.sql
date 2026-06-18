-- ============================================================
-- Session 09: 訂單與庫存模組資料表
-- 在 Supabase SQL Editor 執行此檔
-- ============================================================

-- 1. products — 品項主檔
CREATE TABLE IF NOT EXISTS products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  material    TEXT,
  unit        TEXT DEFAULT '件',
  price       NUMERIC(12,2),
  stock_qty   INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products_user" ON products
  USING (user_id = auth.uid());

-- 2. inventory_logs — 庫存異動記錄
CREATE TABLE IF NOT EXISTS inventory_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  change_qty  INTEGER NOT NULL,        -- 正數=入庫, 負數=出庫
  reason      TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE inventory_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inventory_logs_user" ON inventory_logs
  USING (
    product_id IN (
      SELECT id FROM products WHERE user_id = auth.uid()
    )
  );

-- 3. sales_orders — 銷售訂單
CREATE TABLE IF NOT EXISTS sales_orders (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_id   UUID REFERENCES customers(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT '草稿'
                  CHECK (status IN ('草稿','確認','出貨','完成')),
  total_amount  NUMERIC(14,2) DEFAULT 0,
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sales_orders_user" ON sales_orders
  USING (user_id = auth.uid());

-- 4. sales_order_items — 訂單明細
CREATE TABLE IF NOT EXISTS sales_order_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id  UUID NOT NULL REFERENCES products(id),
  qty         INTEGER NOT NULL DEFAULT 1,
  unit_price  NUMERIC(12,2) NOT NULL
);

ALTER TABLE sales_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sales_order_items_user" ON sales_order_items
  USING (
    order_id IN (
      SELECT id FROM sales_orders WHERE user_id = auth.uid()
    )
  );

-- 5. purchase_orders — 採購單
CREATE TABLE IF NOT EXISTS purchase_orders (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  factory_id    UUID REFERENCES factories(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT '草稿'
                  CHECK (status IN ('草稿','已送出','已收貨')),
  total_amount  NUMERIC(14,2) DEFAULT 0,
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "purchase_orders_user" ON purchase_orders
  USING (user_id = auth.uid());

-- ============================================================
-- 補充（Session 08 待改善）: rfq_inbox 補 customer_id 欄位
-- ============================================================
ALTER TABLE rfq_inbox
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL;
