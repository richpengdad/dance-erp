-- 013_ensure_all_schema.sql
-- 全面检查并补全所有缺失的表、列、外键、索引
-- 安全可重复执行

BEGIN;

-- ============ 1. stores 表补全列 ============
ALTER TABLE stores ADD COLUMN IF NOT EXISTS operator_ids VARCHAR(500);
ALTER TABLE stores ADD COLUMN IF NOT EXISTS store_code VARCHAR(100);
ALTER TABLE stores ALTER COLUMN store_code DROP NOT NULL;

-- ============ 2. package_boxes 表 ============
CREATE TABLE IF NOT EXISTS package_boxes (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id VARCHAR(36),
  name VARCHAR(200) NOT NULL,
  length_cm NUMERIC(10,2),
  width_cm NUMERIC(10,2),
  height_cm NUMERIC(10,2),
  weight_kg NUMERIC(10,3),
  max_items INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS package_boxes_brand_id_idx ON package_boxes(brand_id);

-- ============ 3. store_products 表补全列 ============
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS package_box_id VARCHAR(36);
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS sales_level VARCHAR(20) NOT NULL DEFAULT '平销';
CREATE INDEX IF NOT EXISTS store_products_package_box_id_idx ON store_products(package_box_id);

-- ============ 4. shop_product_variants 表补全列 ============
ALTER TABLE shop_product_variants ADD COLUMN IF NOT EXISTS sales_level VARCHAR(20) NOT NULL DEFAULT '平销';

-- ============ 5. todos 表 ============
CREATE TABLE IF NOT EXISTS todos (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(300) NOT NULL,
  subtitle VARCHAR(500),
  priority VARCHAR(10) NOT NULL DEFAULT 'medium',
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  action_type VARCHAR(20) NOT NULL,
  link_url VARCHAR(500),
  form_fields JSONB,
  context JSONB,
  due_at TIMESTAMPTZ,
  source_type VARCHAR(50),
  source_id VARCHAR(36),
  action_result JSONB,
  completed_by VARCHAR(36),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS todos_user_status_idx ON todos(user_id, status);
CREATE INDEX IF NOT EXISTS todos_user_created_idx ON todos(user_id, created_at);
CREATE INDEX IF NOT EXISTS todos_type_idx ON todos(type);
CREATE INDEX IF NOT EXISTS todos_source_idx ON todos(source_type, source_id);

-- ============ 6. reminders 表 ============
CREATE TABLE IF NOT EXISTS reminders (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(300) NOT NULL,
  content TEXT,
  link_url VARCHAR(500),
  source_type VARCHAR(50),
  source_id VARCHAR(36),
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reminders_user_read_idx ON reminders(user_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS reminders_source_idx ON reminders(source_type, source_id);

-- ============ 7. user_stores 表 ============
CREATE TABLE IF NOT EXISTS user_stores (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(user_id, store_id)
);

-- ============ 8. fba_shipments 表 ============
CREATE TABLE IF NOT EXISTS fba_shipments (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_no VARCHAR(100) NOT NULL UNIQUE,
  store_id VARCHAR(36),
  company_id VARCHAR(36),
  status VARCHAR(50) NOT NULL DEFAULT 'draft',
  total_boxes INTEGER DEFAULT 0,
  total_items INTEGER DEFAULT 0,
  total_weight_kg NUMERIC(10,3) DEFAULT 0,
  destination_address TEXT,
  carrier VARCHAR(100),
  tracking_no VARCHAR(200),
  notes TEXT,
  file_path VARCHAR(500),
  file_name VARCHAR(200),
  created_by VARCHAR(36),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS fba_shipments_store_id_idx ON fba_shipments(store_id);
CREATE INDEX IF NOT EXISTS fba_shipments_company_id_idx ON fba_shipments(company_id);
CREATE INDEX IF NOT EXISTS fba_shipments_status_idx ON fba_shipments(status);

-- ============ 9. fba_shipment_items 表 ============
CREATE TABLE IF NOT EXISTS fba_shipment_items (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id VARCHAR(36) NOT NULL,
  store_product_id VARCHAR(36),
  product_variant_id VARCHAR(36),
  shop_sku VARCHAR(100),
  quantity INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS fba_shipment_items_shipment_id_idx ON fba_shipment_items(shipment_id);
CREATE INDEX IF NOT EXISTS fba_shipment_items_store_product_id_idx ON fba_shipment_items(store_product_id);

-- ============ 10. fba_shipment_boxes 表 ============
CREATE TABLE IF NOT EXISTS fba_shipment_boxes (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id VARCHAR(36) NOT NULL,
  box_no INTEGER NOT NULL,
  length_cm NUMERIC(10,2),
  width_cm NUMERIC(10,2),
  height_cm NUMERIC(10,2),
  actual_weight_kg NUMERIC(10,3),
  items_json JSONB,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS fba_shipment_boxes_shipment_id_idx ON fba_shipment_boxes(shipment_id);

-- ============ 11. sync_logs 表 ============
CREATE TABLE IF NOT EXISTS sync_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(50) NOT NULL,
  total_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  fail_count INTEGER DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============ 12. 全部外键补全 ============
-- stores
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_company_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_brand_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_platform_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE SET NULL;
  END IF;
END $$;

-- brands
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'brands_company_id_fkey' AND table_name = 'brands') THEN
    ALTER TABLE brands ADD CONSTRAINT brands_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'products_company_id_fkey' AND table_name = 'products') THEN
    ALTER TABLE products ADD CONSTRAINT products_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'products_brand_id_fkey' AND table_name = 'products') THEN
    ALTER TABLE products ADD CONSTRAINT products_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;

-- store_products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'store_products_store_id_fkey' AND table_name = 'store_products') THEN
    ALTER TABLE store_products ADD CONSTRAINT store_products_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'store_products_product_id_fkey' AND table_name = 'store_products') THEN
    ALTER TABLE store_products ADD CONSTRAINT store_products_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- product_variants
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'product_variants_product_id_fkey' AND table_name = 'product_variants') THEN
    ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- shop_product_variants
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'shop_product_variants_store_product_id_fkey' AND table_name = 'shop_product_variants') THEN
    ALTER TABLE shop_product_variants ADD CONSTRAINT shop_product_variants_store_product_id_fkey FOREIGN KEY (store_product_id) REFERENCES store_products(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'shop_product_variants_product_variant_id_fkey' AND table_name = 'shop_product_variants') THEN
    ALTER TABLE shop_product_variants ADD CONSTRAINT shop_product_variants_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
  END IF;
END $$;

-- user_stores
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'user_stores_user_id_fkey' AND table_name = 'user_stores') THEN
    ALTER TABLE user_stores ADD CONSTRAINT user_stores_user_id_fkey FOREIGN KEY (user_id) REFERENCES sys_users(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'user_stores_store_id_fkey' AND table_name = 'user_stores') THEN
    ALTER TABLE user_stores ADD CONSTRAINT user_stores_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;

-- user_roles
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'user_roles_user_id_fkey' AND table_name = 'user_roles') THEN
    ALTER TABLE user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES sys_users(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'user_roles_role_id_fkey' AND table_name = 'user_roles') THEN
    ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- role_menus
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'role_menus_role_id_fkey' AND table_name = 'role_menus') THEN
    ALTER TABLE role_menus ADD CONSTRAINT role_menus_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'role_menus_menu_id_fkey' AND table_name = 'role_menus') THEN
    ALTER TABLE role_menus ADD CONSTRAINT role_menus_menu_id_fkey FOREIGN KEY (menu_id) REFERENCES menus(id) ON DELETE CASCADE;
  END IF;
END $$;

-- roles
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'roles_company_id_fkey' AND table_name = 'roles') THEN
    ALTER TABLE roles ADD CONSTRAINT roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- package_boxes
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'package_boxes_brand_id_fkey' AND table_name = 'package_boxes') THEN
    ALTER TABLE package_boxes ADD CONSTRAINT package_boxes_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;

-- fba_shipments
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipments_store_id_fkey' AND table_name = 'fba_shipments') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipments_company_id_fkey' AND table_name = 'fba_shipments') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- fba_shipment_items
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipment_items_shipment_id_fkey' AND table_name = 'fba_shipment_items') THEN
    ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_shipment_items_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipment_items_store_product_id_fkey' AND table_name = 'fba_shipment_items') THEN
    ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_shipment_items_store_product_id_fkey FOREIGN KEY (store_product_id) REFERENCES store_products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- fba_shipment_boxes
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipment_boxes_shipment_id_fkey' AND table_name = 'fba_shipment_boxes') THEN
    ALTER TABLE fba_shipment_boxes ADD CONSTRAINT fba_shipment_boxes_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============ 13. PostgREST 角色授权 ============
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;

COMMIT;

-- ============ 验证输出 ============
SELECT '=== 表检查 ===' AS section;
SELECT 'stores' AS table_name, COUNT(*) AS exists FROM information_schema.tables WHERE table_name = 'stores' AND table_schema = 'public'
UNION ALL SELECT 'store_products', COUNT(*) FROM information_schema.tables WHERE table_name = 'store_products'
UNION ALL SELECT 'shop_product_variants', COUNT(*) FROM information_schema.tables WHERE table_name = 'shop_product_variants'
UNION ALL SELECT 'product_variants', COUNT(*) FROM information_schema.tables WHERE table_name = 'product_variants'
UNION ALL SELECT 'products', COUNT(*) FROM information_schema.tables WHERE table_name = 'products'
UNION ALL SELECT 'package_boxes', COUNT(*) FROM information_schema.tables WHERE table_name = 'package_boxes'
UNION ALL SELECT 'todos', COUNT(*) FROM information_schema.tables WHERE table_name = 'todos'
UNION ALL SELECT 'reminders', COUNT(*) FROM information_schema.tables WHERE table_name = 'reminders'
UNION ALL SELECT 'user_stores', COUNT(*) FROM information_schema.tables WHERE table_name = 'user_stores'
UNION ALL SELECT 'fba_shipments', COUNT(*) FROM information_schema.tables WHERE table_name = 'fba_shipments'
UNION ALL SELECT 'fba_shipment_items', COUNT(*) FROM information_schema.tables WHERE table_name = 'fba_shipment_items'
UNION ALL SELECT 'fba_shipment_boxes', COUNT(*) FROM information_schema.tables WHERE table_name = 'fba_shipment_boxes'
UNION ALL SELECT 'sync_logs', COUNT(*) FROM information_schema.tables WHERE table_name = 'sync_logs';

SELECT '=== 关键列检查 ===' AS section;
SELECT 'stores.operator_ids' AS column_check, COUNT(*) AS exists FROM information_schema.columns WHERE table_name = 'stores' AND column_name = 'operator_ids'
UNION ALL SELECT 'store_products.package_box_id', COUNT(*) FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'package_box_id'
UNION ALL SELECT 'store_products.sales_level', COUNT(*) FROM information_schema.columns WHERE table_name = 'store_products' AND column_name = 'sales_level'
UNION ALL SELECT 'shop_product_variants.sales_level', COUNT(*) FROM information_schema.columns WHERE table_name = 'shop_product_variants' AND column_name = 'sales_level';

SELECT '=== 外键数量 ===' AS section;
SELECT COUNT(*) AS total_foreign_keys FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public';

SELECT '013 全量补全完成' AS result;
