-- 011_sales_level.sql
-- store_products 和 shop_product_variants 新增 sales_level 列
-- 安全可重复执行

BEGIN;

-- store_products 新增 sales_level
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS sales_level VARCHAR(20) NOT NULL DEFAULT '平销';

-- shop_product_variants 新增 sales_level
ALTER TABLE shop_product_variants ADD COLUMN IF NOT EXISTS sales_level VARCHAR(20) NOT NULL DEFAULT '平销';

-- 创建索引
CREATE INDEX IF NOT EXISTS store_products_sales_level_idx ON store_products(sales_level);
CREATE INDEX IF NOT EXISTS shop_product_variants_sales_level_idx ON shop_product_variants(sales_level);

COMMIT;

SELECT '011 sales_level 列创建完成' AS result;
