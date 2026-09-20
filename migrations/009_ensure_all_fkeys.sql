-- 009_ensure_all_fkeys.sql
-- 补全所有缺失的外键约束
-- PostgREST 嵌套查询需要外键, 缺失会导致 API 返回错误/空数据
-- 安全可重复执行

BEGIN;

-- ==================== stores ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'stores_company_id_fkey') THEN
        ALTER TABLE stores ADD CONSTRAINT stores_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'stores_brand_id_fkey') THEN
        ALTER TABLE stores ADD CONSTRAINT stores_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'stores_platform_id_fkey') THEN
        ALTER TABLE stores ADD CONSTRAINT stores_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT;
    END IF;
END $$;

-- ==================== brands ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'brands_company_id_fkey') THEN
        ALTER TABLE brands ADD CONSTRAINT brands_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
END $$;

-- ==================== user_stores ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'user_stores_user_id_fkey') THEN
        ALTER TABLE user_stores ADD CONSTRAINT user_stores_user_id_fkey FOREIGN KEY (user_id) REFERENCES sys_users(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'user_stores_store_id_fkey') THEN
        ALTER TABLE user_stores ADD CONSTRAINT user_stores_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
    END IF;
END $$;

-- ==================== user_roles ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'user_roles_user_id_fkey') THEN
        ALTER TABLE user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES sys_users(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'user_roles_role_id_fkey') THEN
        ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE;
    END IF;
END $$;

-- ==================== role_menus ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'role_menus_role_id_fkey') THEN
        ALTER TABLE role_menus ADD CONSTRAINT role_menus_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'role_menus_menu_id_fkey') THEN
        ALTER TABLE role_menus ADD CONSTRAINT role_menus_menu_id_fkey FOREIGN KEY (menu_id) REFERENCES menus(id) ON DELETE CASCADE;
    END IF;
END $$;

-- ==================== roles ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'roles_company_id_fkey') THEN
        ALTER TABLE roles ADD CONSTRAINT roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ==================== pricing_rules ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'pricing_rules_company_id_fkey') THEN
        ALTER TABLE pricing_rules ADD CONSTRAINT pricing_rules_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'pricing_rules_brand_id_fkey') THEN
        ALTER TABLE pricing_rules ADD CONSTRAINT pricing_rules_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'pricing_rules_platform_id_fkey') THEN
        ALTER TABLE pricing_rules ADD CONSTRAINT pricing_rules_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ==================== materials ====================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'materials_company_id_fkey') THEN
        ALTER TABLE materials ADD CONSTRAINT materials_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'materials_brand_id_fkey') THEN
        ALTER TABLE materials ADD CONSTRAINT materials_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'materials_product_id_fkey') THEN
        ALTER TABLE materials ADD CONSTRAINT materials_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ==================== 重新授权 PostgREST 角色 ====================
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '009 所有外键补全完成' AS result;
