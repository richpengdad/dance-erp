-- ==========================================
-- 023_temu_operations.sql
-- Temu 运营模块：4 张新表 + system_configs 配置项 + 菜单初始化
-- 安全可重复执行
-- ==========================================

-- 1. temu_sku_ext —— Temu SKU 扩展信息
CREATE TABLE IF NOT EXISTS temu_sku_ext (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_product_variant_id VARCHAR(36) NOT NULL,
  supply_price NUMERIC(12,2),
  biz_status VARCHAR(20) NOT NULL DEFAULT 'on_sale',
  first_order_date DATE,
  cert_expires_at DATE,
  is_set BOOLEAN NOT NULL DEFAULT false,
  set_count INTEGER DEFAULT 1,
  title_keywords VARCHAR(300),
  category VARCHAR(100),
  created_by VARCHAR(36),
  updated_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS temu_sku_ext_spv_id_idx
  ON temu_sku_ext (shop_product_variant_id);
CREATE INDEX IF NOT EXISTS temu_sku_ext_biz_status_idx
  ON temu_sku_ext (biz_status);
CREATE INDEX IF NOT EXISTS temu_sku_ext_cert_expires_idx
  ON temu_sku_ext (cert_expires_at);

-- 2. temu_weekly_reports —— 店铺周度数据
CREATE TABLE IF NOT EXISTS temu_weekly_reports (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id VARCHAR(36) NOT NULL,
  week_start DATE NOT NULL,
  settlement_amount NUMERIC(14,2) DEFAULT 0,
  purchase_cost NUMERIC(14,2) DEFAULT 0,
  freight_cost NUMERIC(14,2) DEFAULT 0,
  packaging_cost NUMERIC(14,2) DEFAULT 0,
  penalty_stockout NUMERIC(14,2) DEFAULT 0,
  penalty_delay NUMERIC(14,2) DEFAULT 0,
  penalty_quality NUMERIC(14,2) DEFAULT 0,
  penalty_ip NUMERIC(14,2) DEFAULT 0,
  received_amount NUMERIC(14,2) DEFAULT 0,
  on_sale_sku_count INTEGER DEFAULT 0,
  out_of_stock_sku_count INTEGER DEFAULT 0,
  active_sku_count INTEGER DEFAULT 0,
  inventory_amount NUMERIC(14,2) DEFAULT 0,
  slow_moving_amount NUMERIC(14,2) DEFAULT 0,
  new_submitted_count INTEGER DEFAULT 0,
  approved_count INTEGER DEFAULT 0,
  fluct_notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  submitted_at TIMESTAMPTZ,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS temu_weekly_reports_store_week_idx
  ON temu_weekly_reports (store_id, week_start);
CREATE INDEX IF NOT EXISTS temu_weekly_reports_status_idx
  ON temu_weekly_reports (status);

-- 3. temu_sku_weekly —— SKU 周度数据
CREATE TABLE IF NOT EXISTS temu_sku_weekly (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  spv_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  week_start DATE NOT NULL,
  weekly_sales INTEGER DEFAULT 0,
  stock_qty INTEGER DEFAULT 0,
  stock_age_days INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS temu_sku_weekly_spv_week_idx
  ON temu_sku_weekly (spv_id, week_start);
CREATE INDEX IF NOT EXISTS temu_sku_weekly_store_week_idx
  ON temu_sku_weekly (store_id, week_start);

-- 4. temu_exceptions —— 异常单
CREATE TABLE IF NOT EXISTS temu_exceptions (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_no VARCHAR(50) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  level VARCHAR(10) NOT NULL DEFAULT 'P3',
  type VARCHAR(50) NOT NULL,
  spv_id VARCHAR(36),
  amount NUMERIC(14,2),
  occurred_at TIMESTAMPTZ,
  description TEXT,
  attachment_urls JSONB,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  handle_plan TEXT,
  handle_result TEXT,
  closed_by VARCHAR(36),
  closed_at TIMESTAMPTZ,
  supervisor_comment TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS temu_exceptions_exception_no_idx
  ON temu_exceptions (exception_no);
CREATE INDEX IF NOT EXISTS temu_exceptions_store_idx
  ON temu_exceptions (store_id);
CREATE INDEX IF NOT EXISTS temu_exceptions_status_idx
  ON temu_exceptions (status, level);

-- 5. system_configs 配置项
INSERT INTO system_configs (key, value, description)
VALUES (
  'temu.thresholds',
  '{"penalty_ratio": 0.3, "single_penalty_alert": 5000, "slow_moving_days": 60, "cert_warning_60": 60, "cert_warning_30": 30, "stock_prep_amount": 30000, "stock_prep_qty": 5000, "clearance_price_drop": 0.15, "clearance_amount": 20000, "appeal_penalty": 5000}',
  'Temu 运营阈值配置'
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO system_configs (key, value, description)
VALUES (
  'temu.kpi_weights',
  '{"adult": {"gross_margin": 30, "penalty_ratio": 20, "stockout_rate": 15, "sell_through": 10, "turnover_days": 10, "new_approval": 10, "timeliness": 5}, "kids": {"gross_margin": 25, "penalty_ratio": 25, "stockout_rate": 15, "sell_through": 10, "turnover_days": 10, "new_approval": 5, "timeliness": 10}}',
  'Temu 绩效考核权重配置'
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO system_configs (key, value, description)
VALUES (
  'temu.size_boundary',
  '{"height_cm": 150, "teen_code": "teen", "default_store": "adult"}',
  'Temu 码段边界规则'
)
ON CONFLICT (key) DO NOTHING;

-- 6. 菜单初始化
-- 现有发货中心菜单 ID 为 m-shipment，FBA 发货二级菜单为 m-shipment-fba
-- 新增「Temu 运营」二级菜单
INSERT INTO menus (id, parent_id, name, path, icon, component, sort_order, type, permission_code, is_visible)
SELECT 'm-temu', 'm-shipment', 'Temu 运营', '/temu', 'Store', 'temu', 2, 'menu', NULL, true
WHERE NOT EXISTS (SELECT 1 FROM menus WHERE id = 'm-temu');

-- admin 角色分配菜单
INSERT INTO role_menus (role_id, menu_id)
SELECT 'r-admin', 'm-temu'
WHERE NOT EXISTS (SELECT 1 FROM role_menus WHERE role_id = 'r-admin' AND menu_id = 'm-temu');

-- 7. PostgREST 角色授权
GRANT ALL ON temu_sku_ext TO postgrest_auth;
GRANT ALL ON temu_weekly_reports TO postgrest_auth;
GRANT ALL ON temu_sku_weekly TO postgrest_auth;
GRANT ALL ON temu_exceptions TO postgrest_auth;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
