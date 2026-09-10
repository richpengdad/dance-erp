-- 007 FBA 发货管理表
-- 创建 FBA 发货计划、明细、装箱信息三张表
-- 安全可重复执行

BEGIN;

-- ==================== 1. FBA 发货计划主表 ====================
CREATE TABLE IF NOT EXISTS fba_shipments (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_no VARCHAR(50) NOT NULL UNIQUE,
  shop_id VARCHAR(36) NOT NULL,
  company_id VARCHAR(36) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  plan_name VARCHAR(200) NOT NULL,
  total_items INTEGER NOT NULL DEFAULT 0,
  total_boxes INTEGER NOT NULL DEFAULT 0,
  total_weight_kg DECIMAL(12,2),
  total_weight_lb DECIMAL(12,2),
  total_volume_cm3 DECIMAL(14,2),
  total_volume_in3 DECIMAL(14,2),
  original_excel VARCHAR(500),
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fba_shipments_shop ON fba_shipments(shop_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_company ON fba_shipments(company_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_status ON fba_shipments(status);

-- ==================== 2. FBA 发货计划明细 ====================
CREATE TABLE IF NOT EXISTS fba_shipment_items (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id VARCHAR(36) NOT NULL,
  fnsku VARCHAR(100),
  merchant_sku VARCHAR(200) NOT NULL,
  product_name VARCHAR(500),
  asin VARCHAR(50),
  price DECIMAL(12,2),
  inbound INTEGER DEFAULT 0,
  available INTEGER DEFAULT 0,
  fc_transfer INTEGER DEFAULT 0,
  awd_stock INTEGER DEFAULT 0,
  total_stock INTEGER DEFAULT 0,
  sales_30d INTEGER DEFAULT 0,
  sellable_days DECIMAL(10,2),
  suggested_qty INTEGER DEFAULT 0,
  actual_qty INTEGER NOT NULL,
  units_per_box INTEGER DEFAULT 0,
  total_qty INTEGER DEFAULT 0,
  package_type VARCHAR(50),
  product_id VARCHAR(36),
  variant_id VARCHAR(36),
  original_sku VARCHAR(200),
  mapping_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fba_items_shipment ON fba_shipment_items(shipment_id);
CREATE INDEX IF NOT EXISTS idx_fba_items_sku ON fba_shipment_items(merchant_sku);
CREATE INDEX IF NOT EXISTS idx_fba_items_sort ON fba_shipment_items(sort_order);

-- ==================== 3. FBA 装箱信息 ====================
CREATE TABLE IF NOT EXISTS fba_shipment_boxes (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id VARCHAR(36) NOT NULL,
  box_no VARCHAR(50) NOT NULL,
  weight_kg DECIMAL(10,2) NOT NULL,
  length_cm DECIMAL(10,2) NOT NULL,
  width_cm DECIMAL(10,2) NOT NULL,
  height_cm DECIMAL(10,2) NOT NULL,
  weight_lb DECIMAL(10,2),
  length_in DECIMAL(10,2),
  width_in DECIMAL(10,2),
  height_in DECIMAL(10,2),
  volume_cm3 DECIMAL(14,2),
  volume_in3 DECIMAL(14,2),
  items JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fba_boxes_shipment ON fba_shipment_boxes(shipment_id);

-- ==================== 4. 外键约束（ON DELETE CASCADE） ====================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_shipments_shop_id_fk') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_shop_id_fk FOREIGN KEY (shop_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_shipments_company_id_fk') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_company_id_fk FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_items_shipment_id_fk') THEN
    ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_items_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_boxes_shipment_id_fk') THEN
    ALTER TABLE fba_shipment_boxes ADD CONSTRAINT fba_boxes_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ==================== 5. 授权 PostgREST ====================
GRANT ALL ON fba_shipments, fba_shipment_items, fba_shipment_boxes TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '007 迁移完成' AS result;
