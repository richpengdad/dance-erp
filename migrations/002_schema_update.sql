-- 002_remove_fk_constraints.sql
-- 增量迁移：移除所有外键约束 + 更新公司主体字段
-- 安全可重复执行

BEGIN;

-- ==================== 1. 移除所有外键约束 ====================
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

-- ==================== 3. 重新授权 PostgREST 角色 ====================
GRANT ALL ON companies, brands, sys_users, user_companies, roles, menus, role_menus, user_roles TO postgrest_auth;
GRANT ALL ON platforms, stores, products, store_products TO postgrest_auth;
GRANT ALL ON currencies, exchange_rates, materials, pricing_rules, price_simulations TO postgrest_auth;
GRANT ALL ON health_check TO postgrest_auth;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;
