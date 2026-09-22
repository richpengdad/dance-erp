-- 003_package_boxes.sql
-- 包装盒管理 + 店铺产品关联包装盒
-- 安全可重复执行

-- 1. 创建包装盒表
CREATE TABLE IF NOT EXISTS package_boxes (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  length_cm NUMERIC(10, 2),
  width_cm NUMERIC(10, 2),
  height_cm NUMERIC(10, 2),
  weight_kg NUMERIC(10, 3),
  brand_id VARCHAR(36),  -- nullable = 无品牌
  company_id VARCHAR(36) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  remark TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS package_boxes_company_id_idx ON package_boxes(company_id);
CREATE INDEX IF NOT EXISTS package_boxes_brand_id_idx ON package_boxes(brand_id);
CREATE INDEX IF NOT EXISTS package_boxes_is_active_idx ON package_boxes(is_active);

-- 2. 店铺产品表增加 package_box_id 字段
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS package_box_id VARCHAR(36);
CREATE INDEX IF NOT EXISTS store_products_package_box_id_idx ON store_products(package_box_id);

-- 3. 添加菜单：包装盒管理（系统管理下）
INSERT INTO menus (id, parent_id, name, path, sort_order, icon)
SELECT 'm-system-package', 'm-system', '包装盒管理', '/system/package-boxes', 5, 'Box'
WHERE NOT EXISTS (SELECT 1 FROM menus WHERE id = 'm-system-package');

-- 4. 给超级管理员角色分配新菜单
INSERT INTO role_menus (role_id, menu_id)
SELECT r.id, 'm-system-package'
FROM roles r
WHERE r.code = 'super_admin'
  AND NOT EXISTS (SELECT 1 FROM role_menus rm WHERE rm.role_id = r.id AND rm.menu_id = 'm-system-package');

-- 5. 授权 PostgREST 角色
GRANT SELECT, INSERT, UPDATE, DELETE ON package_boxes TO postgrest_auth;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO postgrest_auth;
