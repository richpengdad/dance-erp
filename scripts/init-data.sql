-- ============================================================
-- init-data.sql - 基础数据初始化脚本
-- 舞蹈服饰跨境电商ERP
-- ============================================================
-- 使用方式:
--   docker exec -i dance-erp-postgres psql -U erp_admin -d dance_erp -f /dev/stdin < scripts/init-data.sql
-- 可安全重复执行（使用 ON CONFLICT DO NOTHING）
-- ============================================================

-- ============================================================
-- 1. 默认公司
-- ============================================================
INSERT INTO companies (id, name, code, legal_name, contact_person, contact_phone, is_active)
VALUES ('c-default', '舞蹈服饰国际贸易有限公司', 'DF', '舞蹈服饰国际贸易有限公司', '管理员', '13800000000', true)
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 2. 默认品牌
-- ============================================================
INSERT INTO brands (id, name, name_en, company_id, is_active)
VALUES ('b-default', '舞韵 DanceWear', 'DanceWear', 'c-default', true)
ON CONFLICT DO NOTHING;

-- ============================================================
-- 3. 超级管理员角色
-- ============================================================
INSERT INTO roles (id, name, code, company_id, data_scope, description, is_active)
VALUES ('r-admin', '超级管理员', 'super_admin', NULL, 'all', '系统超级管理员', true)
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 4. 默认用户（超级管理员）
-- ============================================================
INSERT INTO sys_users (id, username, email, display_name, default_company_id, is_active)
VALUES ('u-admin', 'admin', 'admin@example.com', '超级管理员', 'c-default', true)
ON CONFLICT (username) DO NOTHING;

-- 用户-公司关联
INSERT INTO user_companies (user_id, company_id, is_default)
VALUES ('u-admin', 'c-default', true)
ON CONFLICT DO NOTHING;

-- 用户-角色关联
INSERT INTO user_roles (user_id, role_id)
VALUES ('u-admin', 'r-admin')
ON CONFLICT DO NOTHING;

-- ============================================================
-- 5. 菜单数据
-- ============================================================
INSERT INTO menus (id, parent_id, name, path, icon, component, sort_order, type, permission_code, is_visible) VALUES
('m-dashboard', NULL, '工作台', '/dashboard', 'LayoutDashboard', 'dashboard', 1, 'menu', NULL, true),
('m-system', NULL, '系统管理', '/system', 'Settings', 'system', 2, 'menu', NULL, true),
('m-system-company', 'm-system', '公司主体', '/system/companies', 'Building2', 'system/companies', 1, 'menu', 'system:company:list', true),
('m-system-brand', 'm-system', '品牌管理', '/system/brands', 'Tag', 'system/brands', 2, 'menu', 'system:brand:list', true),
('m-system-user', 'm-system', '用户管理', '/system/users', 'Users', 'system/users', 3, 'menu', 'system:user:list', true),
('m-system-role', 'm-system', '角色权限', '/system/roles', 'Shield', 'system/roles', 4, 'menu', 'system:role:list', true),
('m-platform', NULL, '平台店铺', '/platform', 'Store', 'platform', 3, 'menu', NULL, true),
('m-platform-platforms', 'm-platform', '平台管理', '/platform/platforms', 'Globe', 'platform/platforms', 1, 'menu', 'platform:list', true),
('m-platform-stores', 'm-platform', '店铺管理', '/platform/stores', 'Store', 'platform/stores', 2, 'menu', 'store:list', true),
('m-product', NULL, '产品中心', '/products', 'Package', 'products', 4, 'menu', NULL, true),
('m-product-list', 'm-product', '产品管理', '/products/list', 'Package', 'products/list', 1, 'menu', 'product:list', true),
('m-product-store', 'm-product', '店铺产品', '/products/store-products', 'Link2', 'products/store-products', 2, 'menu', 'store_product:list', true),
('m-product-currency', 'm-product', '币种汇率', '/products/currencies', 'DollarSign', 'products/currencies', 3, 'menu', 'currency:list', true),
('m-product-material', 'm-product', '素材管理', '/products/materials', 'Image', 'products/materials', 4, 'menu', 'material:list', true),
('m-product-pricing', 'm-product', '定价引擎', '/products/pricing', 'Calculator', 'products/pricing', 5, 'menu', 'pricing:list', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 6. 超级管理员角色菜单权限（全部菜单）
-- ============================================================
INSERT INTO role_menus (role_id, menu_id)
SELECT 'r-admin', id FROM menus
ON CONFLICT DO NOTHING;

-- ============================================================
-- 7. 预置平台
-- ============================================================
INSERT INTO platforms (name, name_en, code, icon, default_currency, region, is_system, sort_order) VALUES
('Amazon', 'Amazon', 'amazon', '📦', 'USD', 'Global', true, 1),
('eBay', 'eBay', 'ebay', '🏷️', 'USD', 'Global', true, 2),
('Shopify', 'Shopify', 'shopify', '🛒', 'USD', 'Global', true, 3),
('AliExpress', 'AliExpress', 'aliexpress', '🌐', 'USD', 'Global', true, 4),
('Shopee', 'Shopee', 'shopee', '🦐', 'USD', 'SEA', true, 5),
('Lazada', 'Lazada', 'lazada', '🔥', 'USD', 'SEA', true, 6),
('TikTok Shop', 'TikTok Shop', 'tiktok_shop', '🎵', 'USD', 'Global', true, 7)
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 8. 预置币种
-- ============================================================
INSERT INTO currencies (code, name, name_en, symbol, is_active, sort_order) VALUES
('CNY', '人民币', 'Chinese Yuan', '¥', true, 1),
('USD', '美元', 'US Dollar', '$', true, 2),
('EUR', '欧元', 'Euro', '€', true, 3),
('GBP', '英镑', 'British Pound', '£', true, 4),
('JPY', '日元', 'Japanese Yen', '¥', true, 5),
('KRW', '韩元', 'Korean Won', '₩', true, 6),
('SGD', '新加坡元', 'Singapore Dollar', 'S$', true, 7),
('HKD', '港币', 'Hong Kong Dollar', 'HK$', true, 8),
('THB', '泰铢', 'Thai Baht', '฿', true, 9),
('MYR', '马来西亚林吉特', 'Malaysian Ringgit', 'RM', true, 10)
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 9. 默认汇率
-- ============================================================
INSERT INTO exchange_rates (from_currency, to_currency, rate, effective_date, source, remark) VALUES
('CNY', 'USD', 0.139000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'EUR', 0.128000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'GBP', 0.109000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'JPY', 20.850000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'SGD', 0.188000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'HKD', 1.082000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'THB', 5.030000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'MYR', 0.655000, CURRENT_DATE, 'manual', '初始汇率'),
('CNY', 'KRW', 192.500000, CURRENT_DATE, 'manual', '初始汇率')
ON CONFLICT DO NOTHING;

-- ============================================================
-- 10. 验证数据
-- ============================================================
SELECT '=== 数据统计 ===' AS info;
SELECT 'companies' AS table_name, COUNT(*) AS count FROM companies
UNION ALL SELECT 'brands', COUNT(*) FROM brands
UNION ALL SELECT 'sys_users', COUNT(*) FROM sys_users
UNION ALL SELECT 'roles', COUNT(*) FROM roles
UNION ALL SELECT 'menus', COUNT(*) FROM menus
UNION ALL SELECT 'role_menus', COUNT(*) FROM role_menus
UNION ALL SELECT 'user_companies', COUNT(*) FROM user_companies
UNION ALL SELECT 'user_roles', COUNT(*) FROM user_roles
UNION ALL SELECT 'platforms', COUNT(*) FROM platforms
UNION ALL SELECT 'currencies', COUNT(*) FROM currencies
UNION ALL SELECT 'exchange_rates', COUNT(*) FROM exchange_rates;

-- 完毕
