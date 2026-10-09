-- clear-store-and-shipment-data.sql
-- 清理店铺产品 + FBA发货 + 待办提醒数据，保留基础数据
-- 使用 TRUNCATE CASCADE，强制清理

BEGIN;

TRUNCATE TABLE fba_shipment_boxes CASCADE;
TRUNCATE TABLE fba_shipment_items CASCADE;
TRUNCATE TABLE fba_shipments CASCADE;
TRUNCATE TABLE shop_product_variants CASCADE;
TRUNCATE TABLE store_products CASCADE;
TRUNCATE TABLE reminders CASCADE;
TRUNCATE TABLE todos CASCADE;
TRUNCATE TABLE sync_logs CASCADE;
TRUNCATE TABLE price_simulations CASCADE;
TRUNCATE TABLE import_logs CASCADE;

COMMIT;

SELECT
  '清理完成' AS result,
  (SELECT COUNT(*) FROM store_products) AS store_products_remaining,
  (SELECT COUNT(*) FROM shop_product_variants) AS shop_product_variants_remaining,
  (SELECT COUNT(*) FROM fba_shipments) AS fba_shipments_remaining,
  (SELECT COUNT(*) FROM import_logs) AS import_logs_remaining,
  (SELECT COUNT(*) FROM todos) AS todos_remaining,
  (SELECT COUNT(*) FROM reminders) AS reminders_remaining,
  (SELECT COUNT(*) FROM products) AS products_kept,
  (SELECT COUNT(*) FROM product_variants) AS variants_kept;
