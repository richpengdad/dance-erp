-- 014_fix_fba_fkeys.sql
-- 修正 013 中 fba_shipments 外键列名错误 (shop_id 而非 store_id)
-- 同时确保 stores -> companies 等关键外键存在
-- 安全可重复执行

-- 不用事务包裹, 每条独立执行, 避免一个错误导致全部回滚

-- ============ 1. fba_shipments 外键 (使用 shop_id) ============
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipments_shop_id_fkey' AND table_name = 'fba_shipments') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipments_company_id_fkey' AND table_name = 'fba_shipments') THEN
    ALTER TABLE fba_shipments ADD CONSTRAINT fba_shipments_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============ 2. fba_shipment_items 外键 ============
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipment_items_shipment_id_fkey' AND table_name = 'fba_shipment_items') THEN
    ALTER TABLE fba_shipment_items ADD CONSTRAINT fba_shipment_items_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============ 3. fba_shipment_boxes 外键 ============
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fba_shipment_boxes_shipment_id_fkey' AND table_name = 'fba_shipment_boxes') THEN
    ALTER TABLE fba_shipment_boxes ADD CONSTRAINT fba_shipment_boxes_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES fba_shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============ 4. 确保关键外键 (每个独立执行, 互不影响) ============

-- stores -> companies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_company_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- stores -> brands
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_brand_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;

-- stores -> platforms
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'stores_platform_id_fkey' AND table_name = 'stores') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE SET NULL;
  END IF;
END $$;

-- brands -> companies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'brands_company_id_fkey' AND table_name = 'brands') THEN
    ALTER TABLE brands ADD CONSTRAINT brands_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- products -> companies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'products_company_id_fkey' AND table_name = 'products') THEN
    ALTER TABLE products ADD CONSTRAINT products_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- products -> brands
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'products_brand_id_fkey' AND table_name = 'products') THEN
    ALTER TABLE products ADD CONSTRAINT products_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;

-- store_products -> stores
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'store_products_store_id_fkey' AND table_name = 'store_products') THEN
    ALTER TABLE store_products ADD CONSTRAINT store_products_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE;
  END IF;
END $$;

-- store_products -> products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'store_products_product_id_fkey' AND table_name = 'store_products') THEN
    ALTER TABLE store_products ADD CONSTRAINT store_products_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- product_variants -> products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'product_variants_product_id_fkey' AND table_name = 'product_variants') THEN
    ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- shop_product_variants -> store_products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'shop_product_variants_store_product_id_fkey' AND table_name = 'shop_product_variants') THEN
    ALTER TABLE shop_product_variants ADD CONSTRAINT shop_product_variants_store_product_id_fkey FOREIGN KEY (store_product_id) REFERENCES store_products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- shop_product_variants -> product_variants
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

-- roles -> companies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'roles_company_id_fkey' AND table_name = 'roles') THEN
    ALTER TABLE roles ADD CONSTRAINT roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  END IF;
END $$;

-- package_boxes -> brands
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'package_boxes_brand_id_fkey' AND table_name = 'package_boxes') THEN
    ALTER TABLE package_boxes ADD CONSTRAINT package_boxes_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
  END IF;
END $$;

-- PostgREST 授权
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;

-- ============ 验证输出 ============
SELECT '=== 外键完整列表 ===' AS section;
SELECT
  tc.table_name,
  kcu.column_name,
  ccu.table_name AS foreign_table,
  ccu.column_name AS foreign_column,
  tc.constraint_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
ORDER BY tc.table_name;

SELECT '=== 总数 ===' AS section;
SELECT COUNT(*) AS total_foreign_keys FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public';

SELECT '014 修复完成' AS result;
