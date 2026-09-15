-- 删除 Phoeswan-Amazon 店铺的批量导入数据
-- 只删除通过 import-phoeswan-products.sql 导入的数据
-- 不影响店铺本身及其他手动配置

BEGIN;

-- 先删 shop_product_variants (子表)
DELETE FROM shop_product_variants
WHERE store_product_id IN (
  SELECT id FROM store_products
  WHERE store_id = 'ba8f2bb3-0567-4ddf-9a54-b4008ca97596'
);

-- 再删 store_products (父表)
DELETE FROM store_products
WHERE store_id = 'ba8f2bb3-0567-4ddf-9a54-b4008ca97596';

COMMIT;

SELECT '已删除 store_products: ' || COUNT(*)::text FROM store_products WHERE store_id = 'ba8f2bb3-0567-4ddf-9a54-b4008ca97596';
