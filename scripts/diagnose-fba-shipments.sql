-- 诊断 FBA 发货单数据
\echo ' === FBA 数据量统计 ==='
SELECT 'fba_shipments' AS table_name, COUNT(*) AS cnt FROM fba_shipments
UNION ALL SELECT 'fba_shipment_items', COUNT(*) FROM fba_shipment_items
UNION ALL SELECT 'fba_shipment_boxes', COUNT(*) FROM fba_shipment_boxes;

\echo ''
\echo ' === fba_shipments 前5条 ==='
SELECT id, shipment_no, shop_id, company_id, plan_name, status, created_at
FROM fba_shipments
ORDER BY created_at DESC
LIMIT 5;

\echo ''
\echo ' === fba_shipments 外键检查 ==='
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
  AND tc.table_name IN ('fba_shipments', 'fba_shipment_items', 'fba_shipment_boxes')
  AND tc.table_schema = 'public'
ORDER BY tc.table_name;

\echo ''
\echo ' === stores 表是否有 store_code 列 ==='
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'stores' AND column_name = 'store_code';
