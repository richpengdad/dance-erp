-- 022_quality_center.sql
-- 资质中心 - CPC 资质管理表
-- 安全可重复执行

CREATE TABLE IF NOT EXISTS cpc_certificates (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id VARCHAR(36) NOT NULL,
  color VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'applying',
  expires_at DATE,
  attachment_url VARCHAR(500),
  attachment_name VARCHAR(300),
  remark VARCHAR(500),
  company_id VARCHAR(36),
  brand_id VARCHAR(36),
  created_by VARCHAR(36),
  updated_by VARCHAR(36),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 唯一索引：同款式+颜色唯一（保证不重复建资质）
CREATE UNIQUE INDEX IF NOT EXISTS cpc_certificates_product_color_idx
  ON cpc_certificates (product_id, color);

-- 普通索引
CREATE INDEX IF NOT EXISTS cpc_certificates_status_idx
  ON cpc_certificates (status, expires_at);

CREATE INDEX IF NOT EXISTS cpc_certificates_company_idx
  ON cpc_certificates (company_id);

CREATE INDEX IF NOT EXISTS cpc_certificates_brand_idx
  ON cpc_certificates (brand_id);

-- PostgREST 角色授权（沿用现有规范）
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO postgrest_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON cpc_certificates TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;

-- 菜单数据初始化（幂等）
INSERT INTO menus (id, parent_id, name, path, icon, component, sort_order, type, permission_code, is_visible)
SELECT 'm-quality', NULL, '资质中心', '/quality', 'ShieldCheck', 'quality', 50, 'menu', NULL, true
WHERE NOT EXISTS (SELECT 1 FROM menus WHERE id = 'm-quality');

INSERT INTO menus (id, parent_id, name, path, icon, component, sort_order, type, permission_code, is_visible)
SELECT 'm-quality-cpc', 'm-quality', 'CPC 资质', '/quality/cpc', 'FileBadge', 'quality/cpc', 1, 'menu', NULL, true
WHERE NOT EXISTS (SELECT 1 FROM menus WHERE id = 'm-quality-cpc');

-- 为 admin 角色分配菜单（幂等）
INSERT INTO role_menus (role_id, menu_id)
SELECT 'r-admin', 'm-quality'
WHERE NOT EXISTS (SELECT 1 FROM role_menus WHERE role_id = 'r-admin' AND menu_id = 'm-quality');

INSERT INTO role_menus (role_id, menu_id)
SELECT 'r-admin', 'm-quality-cpc'
WHERE NOT EXISTS (SELECT 1 FROM role_menus WHERE role_id = 'r-admin' AND menu_id = 'm-quality-cpc');
