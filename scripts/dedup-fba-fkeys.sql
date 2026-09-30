-- 删除重复外键，每个关系只保留一个
BEGIN;

-- fba_shipments -> stores (保留 _fkey 后缀的，删除 _fk 后缀的)
ALTER TABLE fba_shipments DROP CONSTRAINT IF EXISTS fba_shipments_shop_id_fk;
ALTER TABLE fba_shipments DROP CONSTRAINT IF EXISTS fba_shipments_company_id_fk;

-- fba_shipment_items -> fba_shipments (保留 _fkey 后缀的，删除 _fk 后缀的)
ALTER TABLE fba_shipment_items DROP CONSTRAINT IF EXISTS fba_items_shipment_id_fk;

-- fba_shipment_boxes -> fba_shipments (保留 _fkey 后缀的，删除 _fk 后缀的)
ALTER TABLE fba_shipment_boxes DROP CONSTRAINT IF EXISTS fba_boxes_shipment_id_fk;

COMMIT;

-- 验证：每个关系应该只有一条外键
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
