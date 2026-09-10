-- 清除所有产品相关数据（用于切换环境后重新同步）
-- 安全可重复执行，不影响基础数据（公司/品牌/平台/菜单/用户/店铺等）
-- 使用方法：docker exec -i dance-erp-postgres psql -U erp_admin -d dance_erp < scripts/clear-products.sql

BEGIN;

-- 1. 清除店铺产品规格（依赖 store_products + product_variants）
DELETE FROM shop_product_variants;

-- 2. 清除店铺产品（依赖 products）
DELETE FROM store_products;

-- 3. 清除产品规格（依赖 products）
DELETE FROM product_variants;

-- 4. 清除同步日志
DELETE FROM sync_logs;

-- 5. 清除产品
DELETE FROM products;

-- 6. 验证
SELECT 'products' AS t, COUNT(*) FROM products
UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants
UNION ALL SELECT 'store_products', COUNT(*) FROM store_products
UNION ALL SELECT 'shop_product_variants', COUNT(*) FROM shop_product_variants
UNION ALL SELECT 'sync_logs', COUNT(*) FROM sync_logs;

COMMIT;
