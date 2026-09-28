-- clear-store-and-shipment-data.sql
-- 清理店铺产品 + FBA发货 + 待办提醒数据，保留基础数据（产品中台数据、店铺、角色帐号等）
-- 安全可重复执行

BEGIN;

-- ==================== FBA 发货数据 ====================
DELETE FROM fba_shipment_boxes;
DELETE FROM fba_shipment_items;
DELETE FROM fba_shipments;

-- ==================== 店铺产品数据 ====================
DELETE FROM shop_product_variants;
DELETE FROM store_products;

-- ==================== 待办与提醒 ====================
DELETE FROM reminders;
DELETE FROM todos;

-- ==================== 同步日志 ====================
DELETE FROM sync_logs;

-- ==================== 价格模拟 ====================
DELETE FROM price_simulations;

COMMIT;

SELECT
  '清理完成' AS result,
  (SELECT COUNT(*) FROM store_products) AS store_products_remaining,
  (SELECT COUNT(*) FROM shop_product_variants) AS shop_product_variants_remaining,
  (SELECT COUNT(*) FROM fba_shipments) AS fba_shipments_remaining,
  (SELECT COUNT(*) FROM fba_shipment_items) AS fba_shipment_items_remaining,
  (SELECT COUNT(*) FROM fba_shipment_boxes) AS fba_shipment_boxes_remaining,
  (SELECT COUNT(*) FROM todos) AS todos_remaining,
  (SELECT COUNT(*) FROM reminders) AS reminders_remaining,
  (SELECT COUNT(*) FROM products) AS products_kept,
  (SELECT COUNT(*) FROM product_variants) AS product_variants_kept;
