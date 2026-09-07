-- 004_user_stores.sql
-- 增量迁移：用户-公司关联改为用户-店铺关联
-- 1. 新建 user_stores 表
-- 2. 从 user_companies 迁移数据（按公司映射到店铺）
-- 3. roles.data_scope 值 'company' → 'store'
-- 4. 清理废弃表 user_companies
-- 安全可重复执行

BEGIN;

-- ==================== 1. 新建 user_stores 表 ====================
CREATE TABLE IF NOT EXISTS user_stores (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     VARCHAR(36) NOT NULL,
    store_id    VARCHAR(36) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, store_id)
);
CREATE INDEX IF NOT EXISTS user_stores_user_id_idx ON user_stores(user_id);
CREATE INDEX IF NOT EXISTS user_stores_store_id_idx ON user_stores(store_id);

-- ==================== 2. 数据迁移：user_companies → user_stores ====================
-- 对于每个 user_companies 记录，找到该公司的所有店铺，创建 user_stores 记录
INSERT INTO user_stores (user_id, store_id)
SELECT uc.user_id, s.id
FROM user_companies uc
JOIN stores s ON s.company_id = uc.company_id
WHERE NOT EXISTS (
    SELECT 1 FROM user_stores us WHERE us.user_id = uc.user_id AND us.store_id = s.id
)
ON CONFLICT DO NOTHING;

-- ==================== 3. 更新 roles.data_scope ====================
UPDATE roles SET data_scope = 'store' WHERE data_scope = 'company';

-- ==================== 4. 清理废弃表 ====================
DROP TABLE IF EXISTS user_companies;

-- ==================== 5. 重新授权 PostgREST 角色 ====================
GRANT ALL ON user_stores TO postgrest_auth;
GRANT ALL ON user_stores TO service_role;
GRANT SELECT ON user_stores TO anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '004 迁移完成' AS result;
