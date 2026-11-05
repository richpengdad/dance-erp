-- 017_stores_link_mode.sql
-- 给店铺表增加关联模式字段：manual(手动) | jushuitan(聚水潭API)
-- 以及聚水潭同步时间戳
-- 安全可重复执行

-- 1. 新增 link_mode 字段
ALTER TABLE stores ADD COLUMN IF NOT EXISTS link_mode VARCHAR(20) NOT NULL DEFAULT 'manual';

-- 2. 新增 jst_synced_at 字段（记录最后一次聚水潭同步时间）
ALTER TABLE stores ADD COLUMN IF NOT EXISTS jst_synced_at TIMESTAMPTZ;

-- 3. 授权 PostgREST 角色
GRANT ALL ON stores TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
