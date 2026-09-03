-- 003_stores_operator_ids.sql
-- 增量迁移：stores 表新增 operator_ids 字段（店铺运营人员，逗号分隔的用户ID）
-- 安全可重复执行

BEGIN;

-- 1. 新增 operator_ids 字段
ALTER TABLE stores ADD COLUMN IF NOT EXISTS operator_ids VARCHAR(500);

-- 2. 重新授权 PostgREST 角色
GRANT ALL ON stores TO postgrest_auth;
GRANT ALL ON stores TO service_role;
GRANT SELECT ON stores TO anon;

COMMIT;

SELECT '003 迁移完成' AS result;
