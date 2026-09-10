-- 002_schema_update.sql
-- 增量迁移：移除外键约束 + 更新公司主体字段 + 用户-店铺关联表重构
-- 安全可重复执行

BEGIN;

-- ==================== 1. 移除外键约束 ====================
ALTER TABLE brands DROP CONSTRAINT IF EXISTS brands_company_id_companies_id_fk;
ALTER TABLE materials DROP CONSTRAINT IF EXISTS materials_product_id_products_id_fk;
ALTER TABLE materials DROP CONSTRAINT IF EXISTS materials_brand_id_brands_id_fk;
ALTER TABLE materials DROP CONSTRAINT IF EXISTS materials_company_id_companies_id_fk;
ALTER TABLE price_simulations DROP CONSTRAINT IF EXISTS price_simulations_pricing_rule_id_pricing_rules_id_fk;
ALTER TABLE price_simulations DROP CONSTRAINT IF EXISTS price_simulations_product_id_products_id_fk;
ALTER TABLE price_simulations DROP CONSTRAINT IF EXISTS price_simulations_store_id_stores_id_fk;
ALTER TABLE pricing_rules DROP CONSTRAINT IF EXISTS pricing_rules_company_id_companies_id_fk;
ALTER TABLE pricing_rules DROP CONSTRAINT IF EXISTS pricing_rules_brand_id_brands_id_fk;
ALTER TABLE pricing_rules DROP CONSTRAINT IF EXISTS pricing_rules_platform_id_platforms_id_fk;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_brand_id_brands_id_fk;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_company_id_companies_id_fk;
ALTER TABLE role_menus DROP CONSTRAINT IF EXISTS role_menus_role_id_roles_id_fk;
ALTER TABLE role_menus DROP CONSTRAINT IF EXISTS role_menus_menu_id_menus_id_fk;
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_company_id_companies_id_fk;
ALTER TABLE store_products DROP CONSTRAINT IF EXISTS store_products_store_id_stores_id_fk;
ALTER TABLE store_products DROP CONSTRAINT IF EXISTS store_products_product_id_products_id_fk;
ALTER TABLE stores DROP CONSTRAINT IF EXISTS stores_company_id_companies_id_fk;
ALTER TABLE stores DROP CONSTRAINT IF EXISTS stores_brand_id_brands_id_fk;
ALTER TABLE stores DROP CONSTRAINT IF EXISTS stores_platform_id_platforms_id_fk;
ALTER TABLE sys_users DROP CONSTRAINT IF EXISTS sys_users_default_company_id_companies_id_fk;
ALTER TABLE user_companies DROP CONSTRAINT IF EXISTS user_companies_user_id_sys_users_id_fk;
ALTER TABLE user_companies DROP CONSTRAINT IF EXISTS user_companies_company_id_companies_id_fk;
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_sys_users_id_fk;
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_id_roles_id_fk;

-- ==================== 2. 更新公司主体字段 ====================
ALTER TABLE companies ADD COLUMN IF NOT EXISTS business_license TEXT;
ALTER TABLE companies DROP COLUMN IF EXISTS contact_person;
ALTER TABLE companies DROP COLUMN IF EXISTS contact_phone;
ALTER TABLE companies DROP COLUMN IF EXISTS address;

-- ==================== 3. 用户-店铺关联表重构 ====================
-- 3.1 创建 user_stores 表（如不存在）
CREATE TABLE IF NOT EXISTS user_stores (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     VARCHAR(36) NOT NULL,
    store_id    VARCHAR(36) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, store_id)
);

-- 3.2 从 user_companies 迁移数据到 user_stores（仅在 user_companies 表存在且 user_stores 为空时执行）
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_companies')
       AND NOT EXISTS (SELECT 1 FROM user_stores) THEN
        -- 通过 user_companies -> company_id -> stores 关联，将用户迁移到对应公司的店铺
        INSERT INTO user_stores (user_id, store_id)
        SELECT DISTINCT uc.user_id, s.id
        FROM user_companies uc
        JOIN stores s ON s.company_id = uc.company_id
        WHERE s.id IS NOT NULL
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- 3.3 移除 sys_users.default_company_id 列（如存在）
ALTER TABLE sys_users DROP COLUMN IF EXISTS default_company_id;

-- 3.4 删除旧的 user_companies 表（数据已迁移）
DROP TABLE IF EXISTS user_companies;

-- ==================== 4. 更新店铺字段 ====================
-- 移除 store_code NOT NULL 约束
ALTER TABLE stores ALTER COLUMN store_code DROP NOT NULL;

-- ==================== 5. 产品规格 + 店铺产品规格 ====================
-- 5.1 创建产品规格表
CREATE TABLE IF NOT EXISTS product_variants (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      VARCHAR(36) NOT NULL,
    sku             VARCHAR(100) NOT NULL,
    name            VARCHAR(200),
    attributes      JSONB DEFAULT '{}',
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id);

-- 5.2 创建店铺产品规格表
CREATE TABLE IF NOT EXISTS shop_product_variants (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    store_product_id VARCHAR(36) NOT NULL,
    product_variant_id VARCHAR(36) NOT NULL,
    shop_sku        VARCHAR(200),
    sale_price      DECIMAL(12,2),
    original_price  DECIMAL(12,2),
    status          VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (store_product_id) REFERENCES store_products(id) ON DELETE CASCADE,
    FOREIGN KEY (product_variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_shop_pv_store_product ON shop_product_variants(store_product_id);
CREATE INDEX IF NOT EXISTS idx_shop_pv_variant ON shop_product_variants(product_variant_id);
CREATE INDEX IF NOT EXISTS idx_shop_pv_status ON shop_product_variants(status);

-- 5.3 为已有产品创建默认规格（产品本身作为默认规格）
INSERT INTO product_variants (product_id, sku, name, attributes, is_active)
SELECT id, sku, name, '{}'::jsonb, true
FROM products
WHERE id NOT IN (SELECT product_id FROM product_variants)
ON CONFLICT DO NOTHING;

-- 5.4 为已有 store_products 创建默认 shop_product_variants
INSERT INTO shop_product_variants (store_product_id, product_variant_id, shop_sku, sale_price, original_price, status)
SELECT
    sp.id,
    pv.id,
    sp.platform_product_id,
    sp.price,
    sp.compare_at_price,
    sp.status
FROM store_products sp
JOIN products p ON p.id = sp.product_id
JOIN product_variants pv ON pv.product_id = p.id
WHERE sp.id NOT IN (SELECT store_product_id FROM shop_product_variants)
ON CONFLICT DO NOTHING;

-- ==================== 6. 删除库存字段 ====================
ALTER TABLE store_products DROP COLUMN IF EXISTS stock_qty;

-- ==================== 7. 创建同步日志表 ====================
CREATE TABLE IF NOT EXISTS sync_logs (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    sync_type       VARCHAR(20) NOT NULL,
    target_table    VARCHAR(50) DEFAULT 'products',
    company_id      VARCHAR(36),
    total_count     INTEGER DEFAULT 0,
    success_count   INTEGER DEFAULT 0,
    fail_count      INTEGER DEFAULT 0,
    status          VARCHAR(20) DEFAULT 'success',
    message         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_company ON sync_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_type ON sync_logs(sync_type);

-- 7.1 Products 唯一索引 (sku + company_id) 用于 upsert
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'products_sku_company_id_uniq') THEN
    CREATE UNIQUE INDEX products_sku_company_id_uniq ON products(sku, company_id);
  END IF;
END $$;

-- 7.2 Products mid_platform_id 唯一索引用于中台同步 upsert
CREATE UNIQUE INDEX IF NOT EXISTS products_mid_platform_id_key ON products(mid_platform_id);

-- ==================== 8. FBA 发货管理 ====================

CREATE TABLE IF NOT EXISTS fba_shipments (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_no     VARCHAR(50) NOT NULL UNIQUE,
    shop_id         VARCHAR(36) NOT NULL,
    company_id      VARCHAR(36) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'draft',
    plan_name        VARCHAR(200) NOT NULL,
    total_items     INTEGER NOT NULL DEFAULT 0,
    total_boxes     INTEGER NOT NULL DEFAULT 0,
    total_weight_kg DECIMAL(12,2),
    total_weight_lb DECIMAL(12,2),
    total_volume_cm3 DECIMAL(14,2),
    total_volume_in3 DECIMAL(14,2),
    original_excel  VARCHAR(500),
    created_by      VARCHAR(36),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_shop ON fba_shipments(shop_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_company ON fba_shipments(company_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_status ON fba_shipments(status);

CREATE TABLE IF NOT EXISTS fba_shipment_items (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id     VARCHAR(36) NOT NULL,
    fnsku           VARCHAR(100),
    merchant_sku    VARCHAR(200) NOT NULL,
    product_name    VARCHAR(500),
    asin            VARCHAR(50),
    price           DECIMAL(12,2),
    inbound         INTEGER DEFAULT 0,
    available       INTEGER DEFAULT 0,
    fc_transfer     INTEGER DEFAULT 0,
    awd_stock       INTEGER DEFAULT 0,
    total_stock     INTEGER DEFAULT 0,
    sales_30d       INTEGER DEFAULT 0,
    sellable_days   DECIMAL(10,2),
    suggested_qty   INTEGER DEFAULT 0,
    actual_qty      INTEGER NOT NULL,
    units_per_box   INTEGER DEFAULT 0,
    total_qty       INTEGER DEFAULT 0,
    package_type    VARCHAR(50),
    product_id      VARCHAR(36),
    variant_id      VARCHAR(36),
    original_sku    VARCHAR(200),
    mapping_status  VARCHAR(20) NOT NULL DEFAULT 'pending',
    sort_order      INTEGER NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fba_items_shipment ON fba_shipment_items(shipment_id);
CREATE INDEX IF NOT EXISTS idx_fba_items_sku ON fba_shipment_items(merchant_sku);
CREATE INDEX IF NOT EXISTS idx_fba_items_sort ON fba_shipment_items(sort_order);

CREATE TABLE IF NOT EXISTS fba_shipment_boxes (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id     VARCHAR(36) NOT NULL,
    box_no          VARCHAR(50) NOT NULL,
    weight_kg       DECIMAL(10,2) NOT NULL,
    length_cm       DECIMAL(10,2) NOT NULL,
    width_cm        DECIMAL(10,2) NOT NULL,
    height_cm       DECIMAL(10,2) NOT NULL,
    weight_lb       DECIMAL(10,2),
    length_in       DECIMAL(10,2),
    width_in        DECIMAL(10,2),
    height_in       DECIMAL(10,2),
    volume_cm3      DECIMAL(14,2),
    volume_in3      DECIMAL(14,2),
    items           JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fba_boxes_shipment ON fba_shipment_boxes(shipment_id);

-- FBA 外键约束（安全可重复执行）
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_shipments_shop_id_fk') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_shop_id_fk FOREIGN KEY (shop_id) REFERENCES stores(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_shipments_company_id_fk') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_company_id_fk FOREIGN KEY (company_id) REFERENCES companies(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_items_shipment_id_fk') THEN
    ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_items_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fba_boxes_shipment_id_fk') THEN
    ALTER TABLE fba_shipment_boxes ADD CONSTRAINT fba_boxes_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ==================== 9. 重新授权 PostgREST 角色 ====================
GRANT ALL ON companies, brands, sys_users, user_stores, roles, menus, role_menus, user_roles TO postgrest_auth;
GRANT ALL ON platforms, stores, products, store_products TO postgrest_auth;
GRANT ALL ON product_variants, shop_product_variants TO postgrest_auth;
GRANT ALL ON currencies, exchange_rates, materials, pricing_rules, price_simulations TO postgrest_auth;
GRANT ALL ON sync_logs, fba_shipments, fba_shipment_items, fba_shipment_boxes TO postgrest_auth;
GRANT ALL ON health_check TO postgrest_auth;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;
