-- 018: 系统配置表（存储聚水潭API Token等全局配置）
-- 安全可重复执行

CREATE TABLE IF NOT EXISTS system_configs (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT,
  description VARCHAR(500),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 预置配置项
INSERT INTO system_configs (key, value, description) 
VALUES ('jst_api_token', '', '聚水潭开放平台API Token')
ON CONFLICT (key) DO NOTHING;

-- 授权 PostgREST 角色
GRANT SELECT, INSERT, UPDATE, DELETE ON system_configs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON system_configs TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
