-- ============================================================
-- 数据库迁移: 001_init.sql
-- 舞蹈服饰跨境电商ERP - 基础数据表结构
-- ============================================================
-- 此文件在 PostgreSQL 容器首次启动时自动执行
-- (docker-entrypoint-initdb.d 挂载点)
-- ============================================================

-- 扩展
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. 系统管理模块
-- ============================================================

-- 1.1 公司主体
CREATE TABLE IF NOT EXISTS companies (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    code        VARCHAR(50) NOT NULL UNIQUE,
    legal_name  VARCHAR(300),
    tax_id      VARCHAR(50),
    business_license TEXT,
    remark      TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_companies_code ON companies(code);
CREATE INDEX IF NOT EXISTS idx_companies_active ON companies(is_active);

-- 1.2 品牌
CREATE TABLE IF NOT EXISTS brands (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    name_en     VARCHAR(200),
    company_id  VARCHAR(36) NOT NULL,
    logo        TEXT,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_brands_company ON brands(company_id);

-- 1.3 系统用户
CREATE TABLE IF NOT EXISTS sys_users (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    username    VARCHAR(50) NOT NULL UNIQUE,
    email       VARCHAR(100) UNIQUE,
    phone       VARCHAR(20),
    display_name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255),
    avatar      TEXT,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    last_login_at TIMESTAMPTZ,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.4 用户-店铺关联 (数据权限基于店铺)
CREATE TABLE IF NOT EXISTS user_stores (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     VARCHAR(36) NOT NULL,
    store_id    VARCHAR(36) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, store_id)
);

-- 1.5 角色
CREATE TABLE IF NOT EXISTS roles (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) NOT NULL,
    code        VARCHAR(50) NOT NULL UNIQUE,
    company_id  VARCHAR(36),
    data_scope  VARCHAR(20) NOT NULL DEFAULT 'self',
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.6 菜单
CREATE TABLE IF NOT EXISTS menus (
    id          VARCHAR(100) PRIMARY KEY,
    parent_id   VARCHAR(100),
    name        VARCHAR(100) NOT NULL,
    path        VARCHAR(200),
    icon        VARCHAR(50),
    component   VARCHAR(200),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    type        VARCHAR(20) NOT NULL DEFAULT 'menu',
    permission_code VARCHAR(100),
    is_visible  BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.7 角色-菜单关联
CREATE TABLE IF NOT EXISTS role_menus (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id     VARCHAR(36) NOT NULL,
    menu_id     VARCHAR(100) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(role_id, menu_id)
);

-- 1.8 用户-角色关联
CREATE TABLE IF NOT EXISTS user_roles (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     VARCHAR(36) NOT NULL,
    role_id     VARCHAR(36) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, role_id)
);

-- ============================================================
-- 2. 平台与店铺管理模块
-- ============================================================

-- 2.1 平台
CREATE TABLE IF NOT EXISTS platforms (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(100) NOT NULL,
    name_en         VARCHAR(100),
    code            VARCHAR(50) NOT NULL UNIQUE,
    icon            VARCHAR(10),
    default_currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    region          VARCHAR(50),
    api_base_url    TEXT,
    config          JSONB DEFAULT '{}',
    is_system       BOOLEAN NOT NULL DEFAULT false,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 店铺
CREATE TABLE IF NOT EXISTS stores (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    store_code  VARCHAR(100) NOT NULL,
    jst_shop_id VARCHAR(100),
    link_mode   VARCHAR(20) NOT NULL DEFAULT 'manual',
    jst_synced_at TIMESTAMPTZ,
    company_id  VARCHAR(36) NOT NULL,
    brand_id   VARCHAR(36),
    platform_id VARCHAR(36) NOT NULL,
    seller_id   VARCHAR(100),
    operator_ids VARCHAR(500),
    region     VARCHAR(50),
    currency   VARCHAR(10) NOT NULL DEFAULT 'USD',
    status     VARCHAR(20) NOT NULL DEFAULT 'active',
    config     JSONB,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(company_id, store_code)
);
CREATE INDEX IF NOT EXISTS idx_stores_company ON stores(company_id);
CREATE INDEX IF NOT EXISTS idx_stores_platform ON stores(platform_id);
CREATE INDEX IF NOT EXISTS idx_stores_brand ON stores(brand_id);

-- ============================================================
-- 3. 产品管理中心模块
-- ============================================================

-- 3.1 产品 (中台同步)
CREATE TABLE IF NOT EXISTS products (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    mid_platform_id  VARCHAR(100),
    sku             VARCHAR(100) NOT NULL,
    name            VARCHAR(500) NOT NULL,
    name_en         VARCHAR(500),
    category        VARCHAR(200),
    brand_id        VARCHAR(36),
    company_id      VARCHAR(36) NOT NULL,
    cost_price      DECIMAL(12,2) NOT NULL DEFAULT 0,
    cost_currency   VARCHAR(10) NOT NULL DEFAULT 'CNY',
    weight          DECIMAL(10,2),
    weight_unit     VARCHAR(10) NOT NULL DEFAULT 'g',
    main_image      TEXT,
    images          JSONB DEFAULT '[]',
    attributes      JSONB DEFAULT '{}',
    description     TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'active',
    sync_status     VARCHAR(20) NOT NULL DEFAULT 'pending',
    sync_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(sku)
);
CREATE INDEX IF NOT EXISTS idx_products_mid ON products(mid_platform_id);
CREATE UNIQUE INDEX IF NOT EXISTS products_mid_platform_id_key ON products(mid_platform_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);

-- 3.2 店铺产品关联
CREATE TABLE IF NOT EXISTS store_products (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id        VARCHAR(36) NOT NULL,
    product_id      VARCHAR(36) NOT NULL,
    platform_product_id VARCHAR(100),
    shop_spu         VARCHAR(200),
    listing_title   VARCHAR(500),
    listing_url     TEXT,
    listing_status  VARCHAR(20) NOT NULL DEFAULT 'draft',
    price           DECIMAL(12,2),
    compare_at_price DECIMAL(12,2),
    currency        VARCHAR(10) NOT NULL DEFAULT 'USD',
    status          VARCHAR(20) NOT NULL DEFAULT 'pending',
    sync_error      TEXT,
    metadata        JSONB,
    last_sync_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(store_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_store_products_store ON store_products(store_id);
CREATE INDEX IF NOT EXISTS idx_store_products_product ON store_products(product_id);
CREATE INDEX IF NOT EXISTS idx_store_products_status ON store_products(listing_status);

-- 3.2.1 产品规格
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

-- 3.2.2 店铺产品规格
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

-- 同步日志表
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
    created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_company ON sync_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_type ON sync_logs(sync_type);

-- Products unique index for upsert
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'products_sku_company_id_uniq') THEN
    CREATE UNIQUE INDEX products_sku_company_id_uniq ON products(sku, company_id);
  END IF;
END $$;

-- FBA 发货管理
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
    picked_up_at    TIMESTAMPTZ,
    arrived_at      TIMESTAMPTZ,
    warehoused_at   TIMESTAMPTZ,
    ship_date       DATE,
    ship_method     VARCHAR(100),
    freight_pieces  INTEGER,
    chargeable_weight DECIMAL(12,2),
    freight_cost_name VARCHAR(200),
    freight_amount  DECIMAL(12,2),
    freight_currency VARCHAR(10),
    freight_unit_price DECIMAL(12,2),
    freight_zipcode VARCHAR(20),
    warehouse_code  VARCHAR(50),
    freight_remark  TEXT,
    created_by      VARCHAR(36),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_shop ON fba_shipments(shop_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_company ON fba_shipments(company_id);
CREATE INDEX IF NOT EXISTS idx_fba_shipments_status ON fba_shipments(status);
ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_shop_id_fk FOREIGN KEY (shop_id) REFERENCES stores(id);
ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_company_id_fk FOREIGN KEY (company_id) REFERENCES companies(id);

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
ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_items_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;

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
ALTER TABLE fba_shipment_boxes ADD CONSTRAINT fba_boxes_shipment_id_fk FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;

-- 3.3 币种
CREATE TABLE IF NOT EXISTS currencies (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(10) NOT NULL UNIQUE,
    name        VARCHAR(50) NOT NULL,
    name_en     VARCHAR(50),
    symbol      VARCHAR(10),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS currencies_code_idx ON currencies(code);

-- 3.4 汇率
CREATE TABLE IF NOT EXISTS exchange_rates (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    from_currency   VARCHAR(10) NOT NULL,
    to_currency     VARCHAR(10) NOT NULL,
    rate            DECIMAL(14,6) NOT NULL,
    effective_date  DATE NOT NULL,
    source          VARCHAR(20) NOT NULL DEFAULT 'manual',
    remark          TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(from_currency, to_currency, effective_date)
);
CREATE INDEX IF NOT EXISTS idx_rates_pair ON exchange_rates(from_currency, to_currency);

-- 3.5 素材
CREATE TABLE IF NOT EXISTS materials (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    type            VARCHAR(20) NOT NULL DEFAULT 'image',
    url             TEXT,
    content         TEXT,
    source          VARCHAR(20) NOT NULL DEFAULT 'local',
    mid_platform_id VARCHAR(100),
    company_id      VARCHAR(36) NOT NULL,
    brand_id        VARCHAR(36),
    product_id      VARCHAR(36),
    is_local_override BOOLEAN NOT NULL DEFAULT false,
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_materials_company ON materials(company_id);
CREATE INDEX IF NOT EXISTS idx_materials_product ON materials(product_id);

-- 3.6 定价规则
CREATE TABLE IF NOT EXISTS pricing_rules (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    rule_type       VARCHAR(30) NOT NULL DEFAULT 'cost_plus',
    config          JSONB NOT NULL DEFAULT '{}',
    company_id      VARCHAR(36),
    brand_id        VARCHAR(36),
    platform_id     VARCHAR(36),
    target_currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    is_active       BOOLEAN NOT NULL DEFAULT true,
    priority        INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pricing_company ON pricing_rules(company_id);

-- 3.7 价格模拟记录
CREATE TABLE IF NOT EXISTS price_simulations (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    pricing_rule_id VARCHAR(36) NOT NULL,
    product_id      VARCHAR(36) NOT NULL,
    store_id        VARCHAR(36),
    cost_price      DECIMAL(12,2) NOT NULL,
    calculated_price DECIMAL(12,2) NOT NULL,
    target_currency VARCHAR(10) NOT NULL,
    breakdown       JSONB DEFAULT '{}',
    is_applied      BOOLEAN NOT NULL DEFAULT false,
    applied_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sim_rule ON price_simulations(pricing_rule_id);
CREATE INDEX IF NOT EXISTS idx_sim_applied ON price_simulations(is_applied);

-- ============================================================
-- 4. 更新时间戳触发器
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 为所有有 updated_at 的表创建触发器
DO $$
DECLARE t TEXT;
BEGIN
    FOR t IN SELECT table_name FROM information_schema.columns WHERE column_name = 'updated_at' AND table_schema = 'public' LOOP
        EXECUTE format('CREATE TRIGGER IF NOT EXISTS trg_%s_updated BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();', t, t);
    END LOOP;
END;
$$;

-- ============================================================
-- 5. 基础数据初始化
-- ============================================================

-- 默认公司：深圳舞美人服饰有限公司
INSERT INTO companies (id, name, code, legal_name, is_active)
VALUES ('c-default', '深圳舞美人服饰有限公司', 'WMR', '深圳舞美人服饰有限公司', true)
ON CONFLICT (id) DO NOTHING;

-- 默认品牌：DayDance
INSERT INTO brands (id, name, name_en, company_id, is_active)
VALUES ('b-default', 'DayDance', 'DayDance', 'c-default', true)
ON CONFLICT DO NOTHING;

-- 超管角色
INSERT INTO roles (id, name, code, company_id, data_scope, description, is_active)
VALUES ('r-admin', '超级管理员', 'super_admin', NULL, 'all', '系统超级管理员', true)
ON CONFLICT (code) DO NOTHING;

-- 默认用户（密码: DanceERP2024!）
INSERT INTO sys_users (id, username, email, display_name, is_active, password_hash)
VALUES ('u-admin', 'admin', 'admin@example.com', '超级管理员', true, '$2b$10$Rm6LmGl5EVhuihfdLCH2U.n3p5E8CuNATdzsjDWyL4PsdBFJI2cB.')
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
VALUES ('u-admin', 'r-admin')
ON CONFLICT DO NOTHING;

-- 7 个预置平台
INSERT INTO platforms (name, name_en, code, icon, default_currency, region, is_system, sort_order) VALUES
('Amazon', 'Amazon', 'amazon', '📦', 'USD', 'Global', true, 1),
('eBay', 'eBay', 'ebay', '🏷️', 'USD', 'Global', true, 2),
('Shopify', 'Shopify', 'shopify', '🛒', 'USD', 'Global', true, 3),
('AliExpress', 'AliExpress', 'aliexpress', '🌐', 'USD', 'Global', true, 4),
('Shopee', 'Shopee', 'shopee', '🦐', 'USD', 'SEA', true, 5),
('Lazada', 'Lazada', 'lazada', '🔥', 'USD', 'SEA', true, 6),
('TikTok Shop', 'TikTok Shop', 'tiktok_shop', '🎵', 'USD', 'Global', true, 7)
ON CONFLICT (code) DO NOTHING;

-- 默认币种
INSERT INTO currencies (code, name, name_en, symbol, is_active, sort_order) VALUES
('CNY', '人民币', 'Chinese Yuan', '¥', true, 1),
('USD', '美元', 'US Dollar', '$', true, 2),
('EUR', '欧元', 'Euro', '€', true, 3),
('GBP', '英镑', 'British Pound', '£', true, 4),
('JPY', '日元', 'Japanese Yen', '¥', true, 5),
('KRW', '韩元', 'Korean Won', '₩', true, 6),
('SGD', '新加坡元', 'Singapore Dollar', 'S$', true, 7),
('HKD', '港币', 'Hong Kong Dollar', 'HK$', true, 8),
('THB', '泰铢', 'Thai Baht', '฿', true, 9),
('MYR', '马来西亚林吉特', 'Malaysian Ringgit', 'RM', true, 10)
ON CONFLICT (code) DO NOTHING;

-- 默认汇率
INSERT INTO exchange_rates (from_currency, to_currency, rate, effective_date, source, remark) VALUES
('CNY', 'USD', 0.139000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'EUR', 0.128000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'GBP', 0.109000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'JPY', 20.850000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'SGD', 0.188000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'HKD', 1.082000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'THB', 5.030000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'MYR', 0.655000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'KRW', 192.500000, CURRENT_DATE, 'manual', '初始汇率')
ON CONFLICT DO NOTHING;

-- 默认菜单
INSERT INTO menus (id, parent_id, name, path, icon, component, sort_order, type, permission_code, is_visible) VALUES
('m-dashboard', NULL, '工作台', '/dashboard', 'LayoutDashboard', 'dashboard', 1, 'menu', NULL, true),
('m-system', NULL, '系统管理', '/system', 'Settings', 'system', 2, 'menu', NULL, true),
('m-system-company', 'm-system', '公司主体', '/system/companies', 'Building2', 'system/companies', 1, 'menu', 'system:company:list', true),
('m-system-brand', 'm-system', '品牌管理', '/system/brands', 'Tag', 'system/brands', 2, 'menu', 'system:brand:list', true),
('m-system-user', 'm-system', '用户管理', '/system/users', 'Users', 'system/users', 3, 'menu', 'system:user:list', true),
('m-system-role', 'm-system', '角色权限', '/system/roles', 'Shield', 'system/roles', 4, 'menu', 'system:role:list', true),
('m-platform', NULL, '平台店铺', '/platform', 'Store', 'platform', 3, 'menu', NULL, true),
('m-platform-platforms', 'm-platform', '平台管理', '/platform/platforms', 'Globe', 'platform/platforms', 1, 'menu', 'platform:list', true),
('m-platform-stores', 'm-platform', '店铺管理', '/platform/stores', 'Store', 'platform/stores', 2, 'menu', 'store:list', true),
('m-product', NULL, '产品中心', '/products', 'Package', 'products', 4, 'menu', NULL, true),
('m-product-list', 'm-product', '产品管理', '/products/list', 'Package', 'products/list', 1, 'menu', 'product:list', true),
('m-product-store', 'm-product', '店铺产品', '/products/store-products', 'Link2', 'products/store-products', 2, 'menu', 'store_product:list', true),
('m-product-currency', 'm-product', '币种汇率', '/products/currencies', 'DollarSign', 'products/currencies', 3, 'menu', 'currency:list', true),
('m-product-material', 'm-product', '素材管理', '/products/materials', 'Image', 'products/materials', 4, 'menu', 'material:list', true),
('m-product-pricing', 'm-product', '定价引擎', '/products/pricing', 'Calculator', 'products/pricing', 5, 'menu', 'pricing:list', true),
('m-quality', NULL, '资质中心', '/quality', 'ShieldCheck', 'quality', 50, 'menu', NULL, true),
('m-quality-cpc', 'm-quality', 'CPC 资质', '/quality/cpc', 'FileBadge', 'quality/cpc', 1, 'menu', NULL, true)
ON CONFLICT (id) DO NOTHING;

-- 超管角色关联所有菜单
INSERT INTO role_menus (role_id, menu_id)
SELECT 'r-admin', id FROM menus
ON CONFLICT DO NOTHING;

-- 默认店铺：DayDance-Amazon（关联 Amazon 平台 + DayDance 品牌）
INSERT INTO stores (id, name, store_code, company_id, brand_id, platform_id, operator_ids, status, currency, config)
SELECT 's-default', 'DayDance-Amazon', 'DD-AMZ-01', 'c-default', 'b-default', p.id, 'u-admin', 'active', 'USD', '{}'
FROM platforms p WHERE p.code = 'amazon'
ON CONFLICT DO NOTHING;

-- 关联超级管理员到默认店铺
INSERT INTO user_stores (user_id, store_id)
VALUES ('u-admin', 's-default')
ON CONFLICT DO NOTHING;

-- 系统配置表
CREATE TABLE IF NOT EXISTS system_configs (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT,
  description VARCHAR(500),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO system_configs (key, value, description)
VALUES ('jst_api_token', '', '聚水潭开放平台API Token')
ON CONFLICT (key) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON system_configs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON system_configs TO service_role;

-- ============================================================
-- PostgREST 角色与权限配置
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgrest_auth') THEN
    CREATE ROLE postgrest_auth LOGIN PASSWORD 'postgrest_local_2024' NOINHERIT;
  END IF;
END $$;

GRANT anon TO postgrest_auth;
GRANT service_role TO postgrest_auth;

GRANT USAGE ON SCHEMA public TO anon, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;

-- 报关费表（多发货单合并报关）
CREATE TABLE IF NOT EXISTS customs_declarations (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    declaration_no  VARCHAR(100),
    total_amount    DECIMAL(12,2),
    currency        VARCHAR(10) DEFAULT 'CNY',
    declaration_date DATE,
    remark          TEXT,
    created_by      VARCHAR(36),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customs_declaration_shipments (
    customs_declaration_id VARCHAR(36) NOT NULL REFERENCES customs_declarations(id) ON DELETE CASCADE,
    shipment_id            VARCHAR(36) NOT NULL REFERENCES fba_shipments(id) ON DELETE CASCADE,
    share_amount           DECIMAL(12,2),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (customs_declaration_id, shipment_id)
);
CREATE INDEX IF NOT EXISTS idx_cds_shipment ON customs_declaration_shipments(shipment_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declarations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declarations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declaration_shipments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON customs_declaration_shipments TO service_role;

-- CPC 资质证书表
CREATE TABLE IF NOT EXISTS cpc_certificates (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      VARCHAR(36) NOT NULL,
    color           VARCHAR(100) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'applying',
    expires_at      DATE,
    attachment_url  VARCHAR(500),
    attachment_name VARCHAR(300),
    remark          VARCHAR(500),
    company_id      VARCHAR(36),
    brand_id        VARCHAR(36),
    created_by      VARCHAR(36),
    updated_by      VARCHAR(36),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS cpc_certificates_product_color_idx ON cpc_certificates(product_id, color);
CREATE INDEX IF NOT EXISTS cpc_certificates_status_idx ON cpc_certificates(status, expires_at);
CREATE INDEX IF NOT EXISTS cpc_certificates_company_idx ON cpc_certificates(company_id);
CREATE INDEX IF NOT EXISTS cpc_certificates_brand_idx ON cpc_certificates(brand_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO service_role;

-- 完毕
