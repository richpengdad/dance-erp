-- ============================================================
-- reset-data.sql - 重置业务数据（保留基础数据）
-- 
-- 功能：清除所有业务数据，仅保留以下基础数据：
--   - 系统菜单
--   - 超级管理员（保留当前密码）
--   - 超管角色 + 超管菜单权限
--   - 默认公司（深圳舞美人服饰有限公司）
--   - 默认品牌（DayDance）
--   - 默认店铺（DayDance-Amazon，关联 Amazon 平台）
--   - 7个预置平台
--   - 10种预置币种
--   - 默认汇率
--
-- 用途：
--   1. 测试环境重新录入数据
--   2. 正式上线前清理测试数据
--   3. 上线后需要重置时也可执行
--
-- 安全特性：
--   - 使用事务，出错自动回滚
--   - 超级管理员密码不会被重置（保留当前密码）
--   - 可安全重复执行
--
-- 执行方式：
--   docker exec -i dance-erp-postgres psql -U erp_admin -d dance_erp < scripts/reset-data.sql
-- ============================================================

BEGIN;

-- ============================================================
-- 1. 临时备份超级管理员数据（保留密码）
-- ============================================================
CREATE TEMP TABLE _admin_backup AS SELECT * FROM sys_users WHERE id = 'u-admin';
CREATE TEMP TABLE _role_admin_backup AS SELECT * FROM roles WHERE id = 'r-admin';
CREATE TEMP TABLE _role_menus_backup AS SELECT * FROM role_menus WHERE role_id = 'r-admin';

-- ============================================================
-- 2. 一次性清除所有业务表（CASCADE 处理外键依赖）
--    注意：不 truncate menus / platforms / currencies / exchange_rates
-- ============================================================
TRUNCATE TABLE 
    price_simulations,
    store_products,
    shop_product_variants,
    product_variants,
    products,
    materials,
    sync_logs,
    user_stores,
    user_roles,
    role_menus,
    stores,
    brands,
    companies,
    roles,
    sys_users
RESTART IDENTITY CASCADE;

-- ============================================================
-- 3. 恢复超级管理员 + 超管角色 + 菜单权限
-- ============================================================
INSERT INTO sys_users SELECT * FROM _admin_backup;
INSERT INTO roles SELECT * FROM _role_admin_backup;
INSERT INTO role_menus SELECT * FROM _role_menus_backup;

-- ============================================================
-- 4. 重新创建基础数据
-- ============================================================

-- 默认公司：深圳舞美人服饰有限公司
INSERT INTO companies (id, name, code, legal_name, is_active)
VALUES ('c-default', '深圳舞美人服饰有限公司', 'WMR', '深圳舞美人服饰有限公司', true)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, code = EXCLUDED.code, legal_name = EXCLUDED.legal_name;

-- 默认品牌：DayDance
INSERT INTO brands (id, name, name_en, company_id, is_active)
VALUES ('b-default', 'DayDance', 'DayDance', 'c-default', true)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, name_en = EXCLUDED.name_en, company_id = EXCLUDED.company_id;

-- 默认店铺：DayDance-Amazon（关联 Amazon 平台 + DayDance 品牌 + 深圳舞美人服饰有限公司）
INSERT INTO stores (id, name, store_code, company_id, brand_id, platform_id, operator_ids, status, currency, config)
SELECT 's-default', 'DayDance-Amazon', 'DD-AMZ-01', 'c-default', 'b-default', p.id, 'u-admin', 'active', 'USD', '{}'
FROM platforms p WHERE p.code = 'amazon'
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    store_code = EXCLUDED.store_code,
    company_id = EXCLUDED.company_id,
    brand_id = EXCLUDED.brand_id,
    platform_id = EXCLUDED.platform_id,
    operator_ids = EXCLUDED.operator_ids,
    status = EXCLUDED.status;

-- 关联超级管理员到默认店铺
INSERT INTO user_stores (user_id, store_id)
VALUES ('u-admin', 's-default')
ON CONFLICT DO NOTHING;

-- ============================================================
-- 5. 重新授权 PostgREST（确保权限不丢失）
-- ============================================================
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

-- ============================================================
-- 6. 验证基础数据
-- ============================================================
DO $$
DECLARE
    menu_count INT;
    user_count INT;
    role_count INT;
    company_count INT;
    brand_count INT;
    platform_count INT;
    currency_count INT;
    store_count INT;
    user_store_count INT;
BEGIN
    SELECT COUNT(*) INTO menu_count FROM menus;
    SELECT COUNT(*) INTO user_count FROM sys_users;
    SELECT COUNT(*) INTO role_count FROM roles;
    SELECT COUNT(*) INTO company_count FROM companies;
    SELECT COUNT(*) INTO brand_count FROM brands;
    SELECT COUNT(*) INTO platform_count FROM platforms;
    SELECT COUNT(*) INTO currency_count FROM currencies;
    SELECT COUNT(*) INTO store_count FROM stores;
    SELECT COUNT(*) INTO user_store_count FROM user_stores;
    
    RAISE NOTICE '=== 重置完成 ===';
    RAISE NOTICE '菜单: % 条', menu_count;
    RAISE NOTICE '用户: % 个 (仅保留超级管理员)', user_count;
    RAISE NOTICE '角色: % 个 (仅保留超管角色)', role_count;
    RAISE NOTICE '公司: % 个', company_count;
    RAISE NOTICE '品牌: % 个', brand_count;
    RAISE NOTICE '店铺: % 个', store_count;
    RAISE NOTICE '用户-店铺关联: % 条', user_store_count;
    RAISE NOTICE '平台: % 个', platform_count;
    RAISE NOTICE '币种: % 种', currency_count;
    
    IF user_count = 0 THEN
        RAISE EXCEPTION '超级管理员丢失，请检查！';
    END IF;
    IF menu_count = 0 THEN
        RAISE EXCEPTION '菜单数据丢失，请检查！';
    END IF;
    IF company_count = 0 THEN
        RAISE EXCEPTION '默认公司丢失，请检查！';
    END IF;
END;
$$;

COMMIT;
