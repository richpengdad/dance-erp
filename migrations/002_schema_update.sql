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

-- ==================== 5. 重新授权 PostgREST 角色 ====================
GRANT ALL ON companies, brands, sys_users, user_stores, roles, menus, role_menus, user_roles TO postgrest_auth;
GRANT ALL ON platforms, stores, products, store_products TO postgrest_auth;
GRANT ALL ON currencies, exchange_rates, materials, pricing_rules, price_simulations TO postgrest_auth;
GRANT ALL ON health_check TO postgrest_auth;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;
