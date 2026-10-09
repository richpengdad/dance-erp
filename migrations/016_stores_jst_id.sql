-- 016_stores_jst_id.sql
-- 给店铺表增加聚水潭ID字段（非必填）
-- 安全可重复执行

-- 1. 新增 jst_shop_id 字段
ALTER TABLE stores ADD COLUMN IF NOT EXISTS jst_shop_id VARCHAR(100);

-- 2. 授权 PostgREST 角色
GRANT ALL ON stores TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
