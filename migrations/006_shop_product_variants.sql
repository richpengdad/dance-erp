-- 006_shop_product_variants.sql
-- 增量迁移：确保 shop_product_variants 表存在 + 修正 store_products 索引
-- 安全可重复执行

BEGIN;

-- ==================== 1. 确保 shop_product_variants 表存在 ====================
CREATE TABLE IF NOT EXISTS shop_product_variants (
    id                  VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    store_product_id    VARCHAR(36) NOT NULL,
    product_variant_id  VARCHAR(36) NOT NULL,
    shop_sku            VARCHAR(200),
    sale_price          DECIMAL(12,2),
    original_price      DECIMAL(12,2),
    status              VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引（安全可重复）
CREATE INDEX IF NOT EXISTS idx_shop_pv_store_product ON shop_product_variants(store_product_id);
CREATE INDEX IF NOT EXISTS idx_shop_pv_variant ON shop_product_variants(product_variant_id);
CREATE INDEX IF NOT EXISTS idx_shop_pv_status ON shop_product_variants(status);

-- ==================== 2. 修正 store_products 索引（status 而非 listing_status） ====================
-- 旧索引在 listing_status 上，代码查询用 status
CREATE INDEX IF NOT EXISTS idx_store_products_status_new ON store_products(status);

-- ==================== 3. 确保 product_variants 表存在 ====================
CREATE TABLE IF NOT EXISTS product_variants (
    id              VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      VARCHAR(36) NOT NULL,
    sku             VARCHAR(100) NOT NULL,
    name            VARCHAR(200),
    attributes      JSONB DEFAULT '{}',
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id);

-- ==================== 4. 确保 sync_logs 表存在 ====================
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

-- ==================== 5. 重新授权 PostgREST ====================
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '006 迁移完成' AS result;
