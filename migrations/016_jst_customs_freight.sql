-- 016: 聚水潭集成 + 报关费 + 货代成本 + 系统配置 + FBA状态重构
-- 安全可重复执行

-- ===== 1. stores 表新增字段 =====
ALTER TABLE stores ADD COLUMN IF NOT EXISTS jst_shop_id VARCHAR(100);
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS link_mode VARCHAR(20) DEFAULT 'manual' NOT NULL;
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS jst_synced_at TIMESTAMPTZ;
ALTER TABLE shop_product_variants ADD COLUMN IF NOT EXISTS shop_spu VARCHAR(200);

-- ===== 2. fba_shipments 表新增货代/状态字段 =====
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS picked_up_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS warehoused_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS ship_method VARCHAR(100);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_pieces INTEGER;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS chargeable_weight NUMERIC(12,2);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_cost_name VARCHAR(200);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_amount NUMERIC(12,2);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_currency VARCHAR(10);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_unit_price NUMERIC(12,2);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_zipcode VARCHAR(20);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS warehouse_code VARCHAR(50);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_remark TEXT;

-- ===== 3. 报关费表 =====
CREATE TABLE IF NOT EXISTS customs_declarations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  declaration_no VARCHAR(100),
  total_amount NUMERIC(12,2),
  currency VARCHAR(10) DEFAULT 'CNY',
  declaration_date DATE,
  remark TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cds_declaration_no_idx ON customs_declarations(declaration_no);

-- ===== 4. 报关费-发货单关联表 =====
CREATE TABLE IF NOT EXISTS customs_declaration_shipments (
  customs_declaration_id VARCHAR(36) NOT NULL,
  shipment_id VARCHAR(36) NOT NULL,
  share_amount NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cds_shipment_id_idx ON customs_declaration_shipments(shipment_id);
CREATE INDEX IF NOT EXISTS cds_declaration_id_idx ON customs_declaration_shipments(customs_declaration_id);

-- 外键（不用事务，独立 DO 块）
DO $$ BEGIN
  ALTER TABLE customs_declaration_shipments
    ADD CONSTRAINT cds_declaration_fk
    FOREIGN KEY (customs_declaration_id) REFERENCES customs_declarations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE customs_declaration_shipments
    ADD CONSTRAINT cds_shipment_fk
    FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 5. 系统配置表 =====
CREATE TABLE IF NOT EXISTS system_configs (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT,
  description VARCHAR(500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===== 6. 更新 fba_shipments 状态默认值（确保旧数据兼容） =====
UPDATE fba_shipments SET status = 'draft' WHERE status IS NULL OR status = '';

-- ===== 7. PostgREST 授权 =====
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declarations TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declaration_shipments TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON system_configs TO anon, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, service_role;

-- ===== 验证 =====
SELECT '=== 016 验证 ===' AS section;

SELECT
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'stores' AND column_name = 'jst_shop_id') AS stores_jst_shop_id,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'link_mode') AS sp_link_mode,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'shop_product_variants' AND column_name = 'shop_spu') AS spv_shop_spu,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'fba_shipments' AND column_name = 'freight_amount') AS fba_freight,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'customs_declarations') AS customs_table,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'customs_declaration_shipments') AS customs_rel_table,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'system_configs') AS sysconfig_table;

SELECT '016 完成' AS result;
