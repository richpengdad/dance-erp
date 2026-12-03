-- 024_ensure_all_columns.sql
-- 合并迁移：确保本地部署的数据库包含所有新增列
-- 适用于从旧版本升级的本地部署，安全可重复执行

-- =============================================
-- stores 表新增列
-- =============================================
ALTER TABLE stores ADD COLUMN IF NOT EXISTS jst_shop_id VARCHAR(100);
ALTER TABLE stores ADD COLUMN IF NOT EXISTS link_mode VARCHAR(20) NOT NULL DEFAULT 'manual';
ALTER TABLE stores ADD COLUMN IF NOT EXISTS jst_synced_at TIMESTAMPTZ;

-- =============================================
-- store_products 表新增列
-- =============================================
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS shop_spu VARCHAR(200);
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS last_sync_at TIMESTAMPTZ;
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS sync_error TEXT;
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS sales_level VARCHAR(50) DEFAULT '平销';
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS package_box_id VARCHAR(36);

-- =============================================
-- fba_shipments 表新增列
-- =============================================
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS carrier_name VARCHAR(100);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(200);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS estimated_delivery DATE;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS actual_delivery DATE;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_cost DECIMAL(12,2);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS customs_cost DECIMAL(12,2);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS pickup_date DATE;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS pickup_confirmed BOOLEAN DEFAULT FALSE;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS pickup_confirmed_by VARCHAR(36);
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS pickup_confirmed_at TIMESTAMPTZ;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS freight_split JSONB;
ALTER TABLE fba_shipments ADD COLUMN IF NOT EXISTS invoice_data JSONB;

-- =============================================
-- product_variants 表新增列
-- =============================================
ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS attributes JSONB DEFAULT '{}';

-- =============================================
-- sys_users 表密码字段（确保 bcrypt 迁移）
-- =============================================
-- 将明文密码迁移为 bcrypt 格式（crypt 函数在 PostgreSQL 中可用）
UPDATE sys_users
SET password_hash = crypt(password_hash, gen_salt('bf', 10))
WHERE password_hash IS NOT NULL
  AND password_hash != ''
  AND password_hash NOT LIKE '$2a$%'
  AND password_hash NOT LIKE '$2b$%'
  AND password_hash NOT LIKE '$2y$%';

-- NULL 或空密码设为默认密码 123456
UPDATE sys_users
SET password_hash = crypt('123456', gen_salt('bf', 10))
WHERE password_hash IS NULL OR password_hash = '';

-- =============================================
-- system_configs 表（Temu 配置）
-- =============================================
CREATE TABLE IF NOT EXISTS system_configs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  config_key VARCHAR(100) UNIQUE NOT NULL,
  config_value JSONB DEFAULT '{}'::jsonb,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- temu_sku_ext 表
-- =============================================
CREATE TABLE IF NOT EXISTS temu_sku_ext (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  spv_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36),
  child_certificate VARCHAR(500),
  is_child_product BOOLEAN DEFAULT FALSE,
  lifecycle_status VARCHAR(20) DEFAULT 'active',
  remark TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- temu_weekly_reports 表
-- =============================================
CREATE TABLE IF NOT EXISTS temu_weekly_reports (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id VARCHAR(36) NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'draft',
  submitted_by VARCHAR(36),
  submitted_at TIMESTAMPTZ,
  data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- temu_sku_weekly 表
-- =============================================
CREATE TABLE IF NOT EXISTS temu_sku_weekly (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id VARCHAR(36) NOT NULL,
  week_start DATE NOT NULL,
  spv_id VARCHAR(36) NOT NULL,
  sales_qty INT DEFAULT 0,
  refund_qty INT DEFAULT 0,
  ad_cost DECIMAL(12,2) DEFAULT 0,
  platform_fee DECIMAL(12,2) DEFAULT 0,
  penalty_amount DECIMAL(12,2) DEFAULT 0,
  remark TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- temu_exceptions 表
-- =============================================
CREATE TABLE IF NOT EXISTS temu_exceptions (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id VARCHAR(36) NOT NULL,
  spv_id VARCHAR(36),
  exception_type VARCHAR(50) NOT NULL,
  priority VARCHAR(10) DEFAULT 'P2',
  status VARCHAR(20) DEFAULT 'pending',
  description TEXT,
  handled_by VARCHAR(36),
  handled_at TIMESTAMPTZ,
  handle_remark TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- cpc_certificates 表
-- =============================================
CREATE TABLE IF NOT EXISTS cpc_certificates (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  product_id VARCHAR(36) NOT NULL,
  color VARCHAR(100) NOT NULL,
  cert_number VARCHAR(200),
  status VARCHAR(20) DEFAULT 'applying',
  issued_at DATE,
  expires_at DATE,
  attachment_url TEXT,
  remark TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- todos 表
-- =============================================
CREATE TABLE IF NOT EXISTS todos (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  priority VARCHAR(10) DEFAULT 'medium',
  status VARCHAR(20) DEFAULT 'pending',
  due_date DATE,
  source VARCHAR(100),
  source_id VARCHAR(200),
  link_url TEXT,
  form_data JSONB,
  confirm_action JSONB,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- reminders 表
-- =============================================
CREATE TABLE IF NOT EXISTS reminders (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(500) NOT NULL,
  content TEXT,
  type VARCHAR(50) DEFAULT 'info',
  source VARCHAR(100),
  source_id VARCHAR(200),
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- sync_logs 表
-- =============================================
CREATE TABLE IF NOT EXISTS sync_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id VARCHAR(36) NOT NULL,
  sync_type VARCHAR(50),
  status VARCHAR(20),
  total_count INT DEFAULT 0,
  success_count INT DEFAULT 0,
  error_count INT DEFAULT 0,
  error_detail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- import_logs 表
-- =============================================
CREATE TABLE IF NOT EXISTS import_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id VARCHAR(36),
  import_type VARCHAR(50) NOT NULL,
  file_name VARCHAR(500),
  total_count INT DEFAULT 0,
  success_count INT DEFAULT 0,
  error_count INT DEFAULT 0,
  error_detail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- 重新授权 PostgREST 角色
-- =============================================
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgrest_auth;

-- 确保特定表权限
GRANT ALL ON stores TO postgrest_auth;
GRANT ALL ON store_products TO postgrest_auth;
GRANT ALL ON shop_product_variants TO postgrest_auth;
GRANT ALL ON fba_shipments TO postgrest_auth;
GRANT ALL ON system_configs TO postgrest_auth;
GRANT ALL ON temu_sku_ext TO postgrest_auth;
GRANT ALL ON temu_weekly_reports TO postgrest_auth;
GRANT ALL ON temu_sku_weekly TO postgrest_auth;
GRANT ALL ON temu_exceptions TO postgrest_auth;
GRANT ALL ON cpc_certificates TO postgrest_auth;
GRANT ALL ON todos TO postgrest_auth;
GRANT ALL ON reminders TO postgrest_auth;
GRANT ALL ON sync_logs TO postgrest_auth;
GRANT ALL ON import_logs TO postgrest_auth;
