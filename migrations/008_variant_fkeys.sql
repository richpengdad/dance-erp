-- 008_variant_fkeys.sql
-- 增量迁移：补充 product_variants 和 shop_product_variants 外键
-- PostgREST 需要外键来识别表间关系，支持嵌套查询
-- 安全可重复执行

BEGIN;

-- 1. product_variants -> products
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE contype = 'f' AND conname = 'product_variants_product_id_fkey'
    ) THEN
        ALTER TABLE product_variants
        ADD CONSTRAINT product_variants_product_id_fkey
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 2. shop_product_variants -> store_products
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE contype = 'f' AND conname = 'shop_product_variants_store_product_id_fkey'
    ) THEN
        ALTER TABLE shop_product_variants
        ADD CONSTRAINT shop_product_variants_store_product_id_fkey
        FOREIGN KEY (store_product_id) REFERENCES store_products(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 3. shop_product_variants -> product_variants
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE contype = 'f' AND conname = 'shop_product_variants_product_variant_id_fkey'
    ) THEN
        ALTER TABLE shop_product_variants
        ADD CONSTRAINT shop_product_variants_product_variant_id_fkey
        FOREIGN KEY (product_variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 4. 重新授权
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgrest_auth;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '008 规格外键添加完成' AS result;
