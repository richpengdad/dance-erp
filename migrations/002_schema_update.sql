-- ============================================================
-- 增量迁移: 002_schema_update.sql
-- 适配另一个对话中的 schema 变更（新增字段 + 重命名）
-- 安全可重复执行，不删除已有数据
-- ============================================================

-- ============================================================
-- 1. companies 表：新增 business_license
-- ============================================================
ALTER TABLE companies ADD COLUMN IF NOT EXISTS business_license TEXT;

-- ============================================================
-- 2. sys_users 表：新增 password_hash
-- ============================================================
ALTER TABLE sys_users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);

-- ============================================================
-- 3. stores 表：重命名 code → store_code，新增 seller_id/config
-- ============================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stores' AND column_name = 'code') THEN
    ALTER TABLE stores RENAME COLUMN code TO store_code;
  END IF;
END $$;

ALTER TABLE stores ADD COLUMN IF NOT EXISTS seller_id VARCHAR(100);
ALTER TABLE stores ADD COLUMN IF NOT EXISTS config JSONB;

-- 将旧的 api_config + metadata 合并到 config（如果有旧数据）
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stores' AND column_name = 'api_config') THEN
    UPDATE stores SET config = COALESCE(api_config, '{}'::jsonb) || COALESCE(metadata, '{}'::jsonb) WHERE config IS NULL;
  END IF;
END $$;

-- ============================================================
-- 4. products 表：重命名 mid_product_id → mid_platform_id，
--    last_synced_at → sync_at，新增 company_id
-- ============================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'mid_product_id') THEN
    ALTER TABLE products RENAME COLUMN mid_product_id TO mid_platform_id;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'last_synced_at') THEN
    ALTER TABLE products RENAME COLUMN last_synced_at TO sync_at;
  END IF;
END $$;

ALTER TABLE products ADD COLUMN IF NOT EXISTS company_id VARCHAR(36) REFERENCES companies(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS products_company_id_idx ON products(company_id);

-- ============================================================
-- 5. store_products 表：重命名 stock → stock_qty，
--    listing_status → status，last_synced_at → last_sync_at
--    新增 compare_at_price, sync_error
-- ============================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'stock') THEN
    ALTER TABLE store_products RENAME COLUMN stock TO stock_qty;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'listing_status') THEN
    ALTER TABLE store_products RENAME COLUMN listing_status TO status;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'last_synced_at') THEN
    ALTER TABLE store_products RENAME COLUMN last_synced_at TO last_sync_at;
  END IF;
END $$;

ALTER TABLE store_products ADD COLUMN IF NOT EXISTS compare_at_price DECIMAL(12,2);
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS sync_error TEXT;

-- ============================================================
-- 6. materials 表：重命名 mid_material_id → mid_platform_id
-- ============================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'mid_material_id') THEN
    ALTER TABLE materials RENAME COLUMN mid_material_id TO mid_platform_id;
  END IF;
END $$;

-- ============================================================
-- 7. role_menus 表：新增 id 主键（schema 中有 id 列）
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'role_menus' AND column_name = 'id') THEN
    ALTER TABLE role_menus ADD COLUMN id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid();
  END IF;
END $$;

-- ============================================================
-- 8. user_roles 表：新增 id 主键（schema 中有 id 列）
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_roles' AND column_name = 'id') THEN
    ALTER TABLE user_roles ADD COLUMN id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid();
  END IF;
END $$;

-- ============================================================
-- 9. 重新授予 PostgREST 权限（新增字段后需要刷新）
-- ============================================================
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;

-- ============================================================
-- 验证
-- ============================================================
SELECT '迁移完成' AS result;
