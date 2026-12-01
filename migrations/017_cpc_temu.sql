-- 017: 资质中心(CPC) + Temu运营模块(5张表)
-- 安全可重复执行

-- ===== 1. CPC 资质证书表 =====
CREATE TABLE IF NOT EXISTS cpc_certificates (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id VARCHAR(36) NOT NULL,
  color VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'applying',
  attachment_url VARCHAR(500),
  attachment_name VARCHAR(300),
  remark VARCHAR(500),
  company_id VARCHAR(36),
  brand_id VARCHAR(36),
  created_by VARCHAR(36),
  updated_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cpc_cert_product_idx ON cpc_certificates(product_id);
CREATE INDEX IF NOT EXISTS cpc_cert_company_idx ON cpc_certificates(company_id);
CREATE INDEX IF NOT EXISTS cpc_cert_status_idx ON cpc_certificates(status);

DO $$ BEGIN
  ALTER TABLE cpc_certificates
    ADD CONSTRAINT cpc_cert_product_fk
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE cpc_certificates
    ADD CONSTRAINT cpc_cert_company_fk
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE cpc_certificates
    ADD CONSTRAINT cpc_cert_brand_fk
    FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 2. Temu SKU 扩展表 =====
CREATE TABLE IF NOT EXISTS temu_sku_ext (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_product_variant_id VARCHAR(36) NOT NULL,
  supply_price NUMERIC(12,2),
  biz_status VARCHAR(20) NOT NULL DEFAULT 'on_sale',
  is_set BOOLEAN NOT NULL DEFAULT FALSE,
  set_count INTEGER DEFAULT 1,
  title_keywords VARCHAR(300),
  category VARCHAR(100),
  created_by VARCHAR(36),
  updated_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS temu_sku_ext_spv_idx ON temu_sku_ext(shop_product_variant_id);

DO $$ BEGIN
  ALTER TABLE temu_sku_ext
    ADD CONSTRAINT temu_sku_ext_spv_fk
    FOREIGN KEY (shop_product_variant_id) REFERENCES shop_product_variants(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 3. Temu 周报表 =====
CREATE TABLE IF NOT EXISTS temu_weekly_reports (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id VARCHAR(36) NOT NULL,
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
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  remark TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS temu_weekly_store_week_idx ON temu_weekly_reports(store_id, week_start);

DO $$ BEGIN
  ALTER TABLE temu_weekly_reports
    ADD CONSTRAINT temu_weekly_store_fk
    FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 4. Temu SKU 周数据 =====
CREATE TABLE IF NOT EXISTS temu_sku_weekly (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  spv_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  week_start DATE NOT NULL,
  weekly_sales INTEGER DEFAULT 0,
  stock_qty INTEGER DEFAULT 0,
  stock_age_days INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT temu_sku_weekly_spv_week_uk UNIQUE (spv_id, week_start)
);

CREATE INDEX IF NOT EXISTS temu_sku_weekly_store_week_idx ON temu_sku_weekly(store_id, week_start);

DO $$ BEGIN
  ALTER TABLE temu_sku_weekly
    ADD CONSTRAINT temu_sku_weekly_spv_fk
    FOREIGN KEY (spv_id) REFERENCES shop_product_variants(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE temu_sku_weekly
    ADD CONSTRAINT temu_sku_weekly_store_fk
    FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 5. Temu 异常单 =====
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT temu_exceptions_exception_no_uk UNIQUE (exception_no)
);

CREATE INDEX IF NOT EXISTS temu_exceptions_store_idx ON temu_exceptions(store_id);
CREATE INDEX IF NOT EXISTS temu_exceptions_status_idx ON temu_exceptions(status, level);

DO $$ BEGIN
  ALTER TABLE temu_exceptions
    ADD CONSTRAINT temu_exceptions_store_fk
    FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE temu_exceptions
    ADD CONSTRAINT temu_exceptions_spv_fk
    FOREIGN KEY (spv_id) REFERENCES shop_product_variants(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== 6. PostgREST 授权 =====
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON temu_sku_ext TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON temu_weekly_reports TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON temu_sku_weekly TO anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON temu_exceptions TO anon, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, service_role;

-- ===== 验证 =====
SELECT '=== 017 验证 ===' AS section;

SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('cpc_certificates','temu_sku_ext','temu_weekly_reports','temu_sku_weekly','temu_exceptions')
ORDER BY table_name;

SELECT '017 完成' AS result;
