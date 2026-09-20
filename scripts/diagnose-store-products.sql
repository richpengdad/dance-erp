-- diagnose-store-products.sql
-- 诊断：检查 store_products 数据 + 外键是否齐全

-- 1. 数据量统计
SELECT 'store_products' AS table_name, COUNT(*) AS cnt FROM store_products
UNION ALL
SELECT 'shop_product_variants', COUNT(*) FROM shop_product_variants
UNION ALL
SELECT 'product_variants', COUNT(*) FROM product_variants
UNION ALL
SELECT 'products', COUNT(*) FROM products;

-- 2. 检查 store_products 是否有数据关联到 Phoeswan-Amazon 店铺
SELECT sp.id, sp.store_id, sp.product_id, sp.status,
       p.name AS product_name,
       (SELECT COUNT(*) FROM shop_product_variants spv WHERE spv.store_product_id = sp.id) AS variant_count
FROM store_products sp
LEFT JOIN products p ON p.id = sp.product_id
ORDER BY sp.created_at DESC
LIMIT 10;

-- 3. 检查所有相关外键是否存在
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
    AND tc.table_name IN ('store_products', 'shop_product_variants', 'product_variants', 'products')
ORDER BY tc.table_name;
