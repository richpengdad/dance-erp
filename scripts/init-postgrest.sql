-- ============================================================
-- init-postgrest.sql - PostgREST 角色与权限初始化
-- ============================================================
-- 此脚本由 db-init 容器在 PostgreSQL 启动后自动执行
-- 创建 PostgREST 所需的数据库角色和表权限
-- 可安全重复执行（使用 IF NOT EXISTS 逻辑）
-- ============================================================

-- ============================================================
-- 1. 创建 PostgREST 连接角色（固定密码，避免 URL 编码问题）
-- ============================================================
DO $$ BEGIN
  -- postgrest_auth: PostgREST 专用连接角色
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgrest_auth') THEN
    CREATE ROLE postgrest_auth LOGIN PASSWORD 'postgrest_local_2024' NOINHERIT;
  END IF;
END $$;

-- ============================================================
-- 2. 创建 PostgREST 切换角色
-- ============================================================
DO $$ BEGIN
  -- anon: 匿名角色（只读权限）
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  -- service_role: 服务角色（完全权限，绕过 RLS）
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;

-- ============================================================
-- 3. 角色切换授权
-- ============================================================
-- postgrest_auth 可以切换到 anon 和 service_role
GRANT anon TO postgrest_auth;
GRANT service_role TO postgrest_auth;

-- erp_admin 也可以切换（备用）
GRANT anon TO erp_admin;
GRANT service_role TO erp_admin;

-- ============================================================
-- 4. 表权限授予
-- ============================================================
-- 授予 schema 使用权限
GRANT USAGE ON SCHEMA public TO anon, service_role;

-- service_role: 完全访问权限（CRUD）
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;

-- anon: 只读权限
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;

-- 完毕
