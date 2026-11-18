-- FBA发货状态流转重构 + 货代成本字段
-- 状态变更：draft → boxed → picked_up → arrived → warehoused
-- 旧状态迁移：generated → boxed, shipped → picked_up

-- 新增时间戳字段
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS picked_up_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS warehoused_at TIMESTAMPTZ;

-- 货代成本字段（已提货后填写）
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS ship_date DATE;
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

-- 迁移旧状态值
UPDATE fba_shipments SET status = 'boxed' WHERE status = 'generated';
UPDATE fba_shipments SET status = 'picked_up' WHERE status = 'shipped';

-- 报关费表（多发货单合并报关）
CREATE TABLE IF NOT EXISTS customs_declarations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  declaration_no VARCHAR(100),
  total_amount NUMERIC(12,2),
  currency VARCHAR(10) DEFAULT 'CNY',
  declaration_date DATE,
  remark TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 报关费-发货单关联表
CREATE TABLE IF NOT EXISTS customs_declaration_shipments (
  customs_declaration_id VARCHAR(36) REFERENCES customs_declarations(id) ON DELETE CASCADE,
  shipment_id VARCHAR(36) REFERENCES fba_shipments(id) ON DELETE CASCADE,
  share_amount NUMERIC(12,2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (customs_declaration_id, shipment_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declarations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declarations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declaration_shipments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declaration_shipments TO service_role;
