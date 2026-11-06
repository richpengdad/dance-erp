-- 019: store_products 新增 shop_spu 字段（店铺SPU / 线上款式编码）
-- 聚水潭同步时填充，非必填

ALTER TABLE store_products ADD COLUMN IF NOT EXISTS shop_spu VARCHAR(200);

COMMENT ON COLUMN store_products.shop_spu IS '店铺SPU（线上款式编码），聚水潭同步时填充';
