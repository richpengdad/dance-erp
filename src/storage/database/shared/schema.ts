import { pgTable, serial, timestamp, varchar, boolean, integer, text, jsonb, numeric, date, index, pgEnum, unique } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// NOTE: Foreign keys use ON DELETE CASCADE (strong ownership) or ON DELETE SET NULL (weak refs).
// This allows PostgREST nested joins to work AND avoids FK violation errors on delete.

// ==================== System Management ====================

// 公司主体
export const companies = pgTable("companies", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  legal_name: varchar("legal_name", { length: 255 }),
  tax_id: varchar("tax_id", { length: 50 }),
  business_license: text("business_license"),
  is_active: boolean("is_active").default(true).notNull(),
  remark: text("remark"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("companies_code_idx").on(table.code),
  index("companies_is_active_idx").on(table.is_active),
]);

// 品牌
export const brands = pgTable("brands", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  name_en: varchar("name_en", { length: 200 }),
  logo: varchar("logo", { length: 500 }),
  company_id: varchar("company_id", { length: 36 }).notNull(),
  description: text("description"),
  is_active: boolean("is_active").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("brands_company_id_idx").on(table.company_id),
  index("brands_is_active_idx").on(table.is_active),
]);

// 系统用户
export const sysUsers = pgTable("sys_users", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  username: varchar("username", { length: 100 }).notNull().unique(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  display_name: varchar("display_name", { length: 100 }).notNull(),
  password_hash: varchar("password_hash", { length: 255 }),
  is_active: boolean("is_active").default(true).notNull(),
  last_login_at: timestamp("last_login_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("sys_users_username_idx").on(table.username),
  index("sys_users_is_active_idx").on(table.is_active),
]);

// 用户-店铺关联表（数据权限基于店铺）
export const userStores = pgTable("user_stores", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(),
  store_id: varchar("store_id", { length: 36 }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("user_stores_user_store_uk").on(table.user_id, table.store_id),
  index("user_stores_user_id_idx").on(table.user_id),
  index("user_stores_store_id_idx").on(table.store_id),
]);

// 角色
export const roles = pgTable("roles", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  company_id: varchar("company_id", { length: 36 }),
  data_scope: varchar("data_scope", { length: 20 }).default("self").notNull(), // self | company | all
  description: text("description"),
  is_active: boolean("is_active").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("roles_code_idx").on(table.code),
  index("roles_company_id_idx").on(table.company_id),
]);

// 菜单/权限
export const menus = pgTable("menus", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  parent_id: varchar("parent_id", { length: 36 }),
  name: varchar("name", { length: 100 }).notNull(),
  path: varchar("path", { length: 200 }),
  icon: varchar("icon", { length: 100 }),
  component: varchar("component", { length: 200 }),
  sort_order: integer("sort_order").default(0).notNull(),
  type: varchar("type", { length: 20 }).default("menu").notNull(), // menu | button | data
  permission_code: varchar("permission_code", { length: 100 }),
  is_visible: boolean("is_visible").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("menus_parent_id_idx").on(table.parent_id),
  index("menus_type_idx").on(table.type),
  index("menus_permission_code_idx").on(table.permission_code),
]);

// 角色-菜单关联
export const roleMenus = pgTable("role_menus", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  role_id: varchar("role_id", { length: 36 }).notNull(),
  menu_id: varchar("menu_id", { length: 36 }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("role_menus_role_menu_uk").on(table.role_id, table.menu_id),
  index("role_menus_role_id_idx").on(table.role_id),
  index("role_menus_menu_id_idx").on(table.menu_id),
]);

// 用户-角色关联
export const userRoles = pgTable("user_roles", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(),
  role_id: varchar("role_id", { length: 36 }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("user_roles_user_role_uk").on(table.user_id, table.role_id),
  index("user_roles_user_id_idx").on(table.user_id),
  index("user_roles_role_id_idx").on(table.role_id),
]);

// ==================== Platform & Store ====================

// 平台
export const platforms = pgTable("platforms", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  name_en: varchar("name_en", { length: 100 }),
  code: varchar("code", { length: 50 }).notNull().unique(),
  icon: varchar("icon", { length: 50 }),
  api_base_url: varchar("api_base_url", { length: 500 }),
  default_currency: varchar("default_currency", { length: 10 }).default("USD"),
  region: varchar("region", { length: 50 }),
  is_system: boolean("is_system").default(false).notNull(), // system preset or custom
  is_active: boolean("is_active").default(true).notNull(),
  sort_order: integer("sort_order").default(0).notNull(),
  config: jsonb("config"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("platforms_code_idx").on(table.code),
  index("platforms_is_active_idx").on(table.is_active),
]);

// 店铺
export const stores = pgTable("stores", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  store_code: varchar("store_code", { length: 100 }).notNull(),
  jst_shop_id: varchar("jst_shop_id", { length: 100 }),
  link_mode: varchar("link_mode", { length: 20 }).default("manual").notNull(),
  jst_synced_at: timestamp("jst_synced_at", { withTimezone: true }),
  company_id: varchar("company_id", { length: 36 }).notNull(),
  brand_id: varchar("brand_id", { length: 36 }),
  platform_id: varchar("platform_id", { length: 36 }).notNull(),
  operator_ids: varchar("operator_ids", { length: 500 }),
  region: varchar("region", { length: 50 }),
  currency: varchar("currency", { length: 10 }).default("USD").notNull(),
  status: varchar("status", { length: 20 }).default("active").notNull(), // active | inactive | suspended
  config: jsonb("config"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("stores_code_company_uk").on(table.store_code, table.company_id),
  index("stores_company_id_idx").on(table.company_id),
  index("stores_brand_id_idx").on(table.brand_id),
  index("stores_platform_id_idx").on(table.platform_id),
  index("stores_status_idx").on(table.status),
]);

// ==================== Product Center ====================

// 产品
export const products = pgTable("products", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  sku: varchar("sku", { length: 100 }).notNull(),
  name: varchar("name", { length: 300 }).notNull(),
  name_en: varchar("name_en", { length: 300 }),
  category: varchar("category", { length: 100 }),
  brand_id: varchar("brand_id", { length: 36 }),
  company_id: varchar("company_id", { length: 36 }).notNull(),
  description: text("description"),
  images: jsonb("images"),
  attributes: jsonb("attributes"),
  cost_price: numeric("cost_price", { precision: 12, scale: 2 }),
  cost_currency: varchar("cost_currency", { length: 10 }).default("CNY").notNull(),
  status: varchar("status", { length: 20 }).default("draft").notNull(), // draft | active | inactive
  mid_platform_id: varchar("mid_platform_id", { length: 100 }),
  sync_at: timestamp("sync_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("products_sku_company_uk").on(table.sku, table.company_id),
  unique("products_mid_platform_id_key").on(table.mid_platform_id),
  index("products_company_id_idx").on(table.company_id),
  index("products_brand_id_idx").on(table.brand_id),
  index("products_status_idx").on(table.status),
  index("products_category_idx").on(table.category),
]);

// 包装盒管理
export const packageBoxes = pgTable("package_boxes", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  length_cm: numeric("length_cm", { precision: 10, scale: 2 }),
  width_cm: numeric("width_cm", { precision: 10, scale: 2 }),
  height_cm: numeric("height_cm", { precision: 10, scale: 2 }),
  weight_kg: numeric("weight_kg", { precision: 10, scale: 3 }),
  brand_id: varchar("brand_id", { length: 36 }), // nullable = no brand
  company_id: varchar("company_id", { length: 36 }).notNull(),
  is_active: boolean("is_active").default(true).notNull(),
  remark: text("remark"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("package_boxes_company_id_idx").on(table.company_id),
  index("package_boxes_brand_id_idx").on(table.brand_id),
  index("package_boxes_is_active_idx").on(table.is_active),
]);

// 店铺产品关联
export const storeProducts = pgTable("store_products", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  store_id: varchar("store_id", { length: 36 }).notNull(),
  product_id: varchar("product_id", { length: 36 }).notNull(),
  platform_product_id: varchar("platform_product_id", { length: 200 }),
  shop_spu: varchar("shop_spu", { length: 200 }), // 店铺SPU（线上款式编码），聚水潭同步时填充
  listing_title: varchar("listing_title", { length: 500 }),
  listing_url: varchar("listing_url", { length: 1000 }),
  price: numeric("price", { precision: 12, scale: 2 }),
  compare_at_price: numeric("compare_at_price", { precision: 12, scale: 2 }),
  currency: varchar("currency", { length: 10 }).default("USD").notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(), // pending | listed | unlisted | error
  package_box_id: varchar("package_box_id", { length: 36 }), // 关联包装盒
  sales_level: varchar("sales_level", { length: 20 }).default("平销").notNull(), // 爆款|热销|平销|低销|滞销|清仓
  last_sync_at: timestamp("last_sync_at", { withTimezone: true }),
  sync_error: text("sync_error"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("store_products_store_product_uk").on(table.store_id, table.product_id),
  index("store_products_store_id_idx").on(table.store_id),
  index("store_products_product_id_idx").on(table.product_id),
  index("store_products_status_idx").on(table.status),
  index("store_products_package_box_id_idx").on(table.package_box_id),
]);

// 产品规格
export const productVariants = pgTable("product_variants", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  product_id: varchar("product_id", { length: 36 }).notNull(),
  sku: varchar("sku", { length: 100 }).notNull(),
  name: varchar("name", { length: 200 }),
  attributes: jsonb("attributes"),
  is_active: boolean("is_active").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("product_variants_product_id_idx").on(table.product_id),
]);

// 店铺产品规格
export const shopProductVariants = pgTable("shop_product_variants", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  store_product_id: varchar("store_product_id", { length: 36 }).notNull(),
  product_variant_id: varchar("product_variant_id", { length: 36 }).notNull(),
  shop_sku: varchar("shop_sku", { length: 200 }),
  sale_price: numeric("sale_price", { precision: 12, scale: 2 }),
  original_price: numeric("original_price", { precision: 12, scale: 2 }),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  sales_level: varchar("sales_level", { length: 20 }).default("平销").notNull(), // 爆款|热销|平销|低销|滞销|清仓
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("shop_product_variants_store_product_id_idx").on(table.store_product_id),
  index("shop_product_variants_product_variant_id_idx").on(table.product_variant_id),
  index("shop_product_variants_status_idx").on(table.status),
]);

// 同步日志
export const syncLogs = pgTable("sync_logs", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  sync_type: varchar("sync_type", { length: 20 }).notNull(), // FULL | INCREMENTAL
  target_table: varchar("target_table", { length: 50 }).default("products"),
  company_id: varchar("company_id", { length: 36 }),
  total_count: integer("total_count").default(0),
  success_count: integer("success_count").default(0),
  fail_count: integer("fail_count").default(0),
  status: varchar("status", { length: 20 }).default("success"), // success | partial | failed
  message: text("message"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// 币种
export const currencies = pgTable("currencies", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  code: varchar("code", { length: 10 }).notNull().unique(),
  name: varchar("name", { length: 50 }).notNull(),
  name_en: varchar("name_en", { length: 50 }),
  symbol: varchar("symbol", { length: 10 }),
  is_active: boolean("is_active").default(true).notNull(),
  sort_order: integer("sort_order").default(0).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("currencies_code_idx").on(table.code),
]);

// 汇率
export const exchangeRates = pgTable("exchange_rates", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  from_currency: varchar("from_currency", { length: 10 }).notNull(),
  to_currency: varchar("to_currency", { length: 10 }).notNull(),
  rate: numeric("rate", { precision: 18, scale: 6 }).notNull(),
  effective_date: timestamp("effective_date", { withTimezone: true }).notNull(),
  source: varchar("source", { length: 20 }).default("manual").notNull(), // manual | import | api
  remark: text("remark"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("exchange_rates_from_to_idx").on(table.from_currency, table.to_currency),
  index("exchange_rates_effective_date_idx").on(table.effective_date),
]);

// 素材
export const materials = pgTable("materials", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  type: varchar("type", { length: 20 }).default("image").notNull(), // image | video | text
  url: varchar("url", { length: 1000 }),
  content: text("content"),
  source: varchar("source", { length: 20 }).default("local").notNull(), // mid_platform | local
  mid_platform_id: varchar("mid_platform_id", { length: 100 }),
  product_id: varchar("product_id", { length: 36 }),
  brand_id: varchar("brand_id", { length: 36 }),
  company_id: varchar("company_id", { length: 36 }).notNull(),
  metadata: jsonb("metadata"),
  is_local_override: boolean("is_local_override").default(false).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("materials_company_id_idx").on(table.company_id),
  index("materials_brand_id_idx").on(table.brand_id),
  index("materials_product_id_idx").on(table.product_id),
  index("materials_type_idx").on(table.type),
]);

// 定价规则
export const pricingRules = pgTable("pricing_rules", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 200 }).notNull(),
  rule_type: varchar("rule_type", { length: 30 }).notNull(), // cost_plus | fixed_margin | tiered | competitor
  company_id: varchar("company_id", { length: 36 }).notNull(),
  brand_id: varchar("brand_id", { length: 36 }),
  platform_id: varchar("platform_id", { length: 36 }),
  target_currency: varchar("target_currency", { length: 10 }).default("USD").notNull(),
  config: jsonb("config").notNull(),
  is_active: boolean("is_active").default(true).notNull(),
  priority: integer("priority").default(0).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("pricing_rules_company_id_idx").on(table.company_id),
  index("pricing_rules_brand_id_idx").on(table.brand_id),
  index("pricing_rules_platform_id_idx").on(table.platform_id),
  index("pricing_rules_rule_type_idx").on(table.rule_type),
]);

// 定价模拟记录
export const priceSimulations = pgTable("price_simulations", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  pricing_rule_id: varchar("pricing_rule_id", { length: 36 }).notNull(),
  product_id: varchar("product_id", { length: 36 }).notNull(),
  store_id: varchar("store_id", { length: 36 }),
  cost_price: numeric("cost_price", { precision: 12, scale: 2 }).notNull(),
  cost_currency: varchar("cost_currency", { length: 10 }).notNull(),
  calculated_price: numeric("calculated_price", { precision: 12, scale: 2 }).notNull(),
  target_currency: varchar("target_currency", { length: 10 }).notNull(),
  exchange_rate: numeric("exchange_rate", { precision: 18, scale: 6 }),
  breakdown: jsonb("breakdown"),
  is_applied: boolean("is_applied").default(false).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("price_simulations_rule_id_idx").on(table.pricing_rule_id),
  index("price_simulations_product_id_idx").on(table.product_id),
]);

// 系统表 - 必须保留
export const healthCheck = pgTable("health_check", {
  id: serial().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

// ==================== FBA 发货管理 ====================

// FBA 发货计划主表
export const fbaShipments = pgTable("fba_shipments", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  shipment_no: varchar("shipment_no", { length: 50 }).notNull().unique(),
  shop_id: varchar("shop_id", { length: 36 }).notNull(),
  company_id: varchar("company_id", { length: 36 }).notNull(),
  status: varchar("status", { length: 20 }).default("draft").notNull(), // draft | boxed | picked_up | arrived | warehoused
  plan_name: varchar("plan_name", { length: 200 }).notNull(),
  total_items: integer("total_items").default(0).notNull(),
  total_boxes: integer("total_boxes").default(0).notNull(),
  total_weight_kg: numeric("total_weight_kg", { precision: 12, scale: 2 }),
  total_weight_lb: numeric("total_weight_lb", { precision: 12, scale: 2 }),
  total_volume_cm3: numeric("total_volume_cm3", { precision: 14, scale: 2 }),
  total_volume_in3: numeric("total_volume_in3", { precision: 14, scale: 2 }),
  original_excel: varchar("original_excel", { length: 500 }),
  // 状态时间戳
  picked_up_at: timestamp("picked_up_at", { withTimezone: true }),
  arrived_at: timestamp("arrived_at", { withTimezone: true }),
  warehoused_at: timestamp("warehoused_at", { withTimezone: true }),
  // 货代成本（已提货后填写）
  ship_date: date("ship_date"),
  ship_method: varchar("ship_method", { length: 100 }),
  freight_pieces: integer("freight_pieces"),
  chargeable_weight: numeric("chargeable_weight", { precision: 12, scale: 2 }),
  freight_cost_name: varchar("freight_cost_name", { length: 200 }),
  freight_amount: numeric("freight_amount", { precision: 12, scale: 2 }),
  freight_currency: varchar("freight_currency", { length: 10 }),
  freight_unit_price: numeric("freight_unit_price", { precision: 12, scale: 2 }),
  freight_zipcode: varchar("freight_zipcode", { length: 20 }),
  warehouse_code: varchar("warehouse_code", { length: 50 }),
  freight_remark: text("freight_remark"),
  created_by: varchar("created_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("fba_shipments_shop_id_idx").on(table.shop_id),
  index("fba_shipments_company_id_idx").on(table.company_id),
  index("fba_shipments_status_idx").on(table.status),
]);

// 报关费（多发货单合并报关）
export const customsDeclarations = pgTable("customs_declarations", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  declaration_no: varchar("declaration_no", { length: 100 }),
  total_amount: numeric("total_amount", { precision: 12, scale: 2 }),
  currency: varchar("currency", { length: 10 }).default("CNY"),
  declaration_date: date("declaration_date"),
  remark: text("remark"),
  created_by: varchar("created_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 报关费-发货单关联
export const customsDeclarationShipments = pgTable("customs_declaration_shipments", {
  customs_declaration_id: varchar("customs_declaration_id", { length: 36 }).notNull(),
  shipment_id: varchar("shipment_id", { length: 36 }).notNull(),
  share_amount: numeric("share_amount", { precision: 12, scale: 2 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("cds_shipment_id_idx").on(table.shipment_id),
]);

// FBA 发货计划明细
export const fbaShipmentItems = pgTable("fba_shipment_items", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  shipment_id: varchar("shipment_id", { length: 36 }).notNull(),
  fnsku: varchar("fnsku", { length: 100 }),
  merchant_sku: varchar("merchant_sku", { length: 200 }).notNull(),
  product_name: varchar("product_name", { length: 500 }),
  asin: varchar("asin", { length: 50 }),
  price: numeric("price", { precision: 12, scale: 2 }),
  inbound: integer("inbound").default(0),
  available: integer("available").default(0),
  fc_transfer: integer("fc_transfer").default(0),
  awd_stock: integer("awd_stock").default(0),
  total_stock: integer("total_stock").default(0),
  sales_30d: integer("sales_30d").default(0),
  sellable_days: numeric("sellable_days", { precision: 10, scale: 2 }),
  suggested_qty: integer("suggested_qty").default(0),
  actual_qty: integer("actual_qty").notNull(),
  units_per_box: integer("units_per_box").default(0),
  total_qty: integer("total_qty").default(0),
  package_type: varchar("package_type", { length: 50 }),
  product_id: varchar("product_id", { length: 36 }),
  variant_id: varchar("variant_id", { length: 36 }),
  original_sku: varchar("original_sku", { length: 200 }),
  mapping_status: varchar("mapping_status", { length: 20 }).default("pending").notNull(), // pending | mapped | failed
  sort_order: integer("sort_order").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("fba_shipment_items_shipment_id_idx").on(table.shipment_id),
  index("fba_shipment_items_merchant_sku_idx").on(table.merchant_sku),
  index("fba_shipment_items_sort_order_idx").on(table.sort_order),
]);

// FBA 装箱信息
export const fbaShipmentBoxes = pgTable("fba_shipment_boxes", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  shipment_id: varchar("shipment_id", { length: 36 }).notNull(),
  box_no: varchar("box_no", { length: 50 }).notNull(),
  weight_kg: numeric("weight_kg", { precision: 10, scale: 2 }).notNull(),
  length_cm: numeric("length_cm", { precision: 10, scale: 2 }).notNull(),
  width_cm: numeric("width_cm", { precision: 10, scale: 2 }).notNull(),
  height_cm: numeric("height_cm", { precision: 10, scale: 2 }).notNull(),
  weight_lb: numeric("weight_lb", { precision: 10, scale: 2 }),
  length_in: numeric("length_in", { precision: 10, scale: 2 }),
  width_in: numeric("width_in", { precision: 10, scale: 2 }),
  height_in: numeric("height_in", { precision: 10, scale: 2 }),
  volume_cm3: numeric("volume_cm3", { precision: 14, scale: 2 }),
  volume_in3: numeric("volume_in3", { precision: 14, scale: 2 }),
  items: jsonb("items"), // [{ item_id, merchant_sku, original_sku, quantity }]
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("fba_shipment_boxes_shipment_id_idx").on(table.shipment_id),
]);

// ==================== 待办与提醒 ====================
export const todos = pgTable("todos", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  subtitle: varchar("subtitle", { length: 500 }),
  priority: varchar("priority", { length: 10 }).default("medium").notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  action_type: varchar("action_type", { length: 20 }).notNull(),
  link_url: varchar("link_url", { length: 500 }),
  form_fields: jsonb("form_fields"),
  context: jsonb("context"),
  due_at: timestamp("due_at", { withTimezone: true }),
  source_type: varchar("source_type", { length: 50 }),
  source_id: varchar("source_id", { length: 36 }),
  action_result: jsonb("action_result"),
  completed_by: varchar("completed_by", { length: 36 }),
  completed_at: timestamp("completed_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("todos_user_status_idx").on(table.user_id, table.status),
  index("todos_user_created_idx").on(table.user_id, table.created_at),
  index("todos_type_idx").on(table.type),
  index("todos_source_idx").on(table.source_type, table.source_id),
]);

export const reminders = pgTable("reminders", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  content: text("content"),
  link_url: varchar("link_url", { length: 500 }),
  source_type: varchar("source_type", { length: 50 }),
  source_id: varchar("source_id", { length: 36 }),
  is_read: boolean("is_read").default(false).notNull(),
  read_at: timestamp("read_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("reminders_user_read_idx").on(table.user_id, table.is_read, table.created_at),
  index("reminders_source_idx").on(table.source_type, table.source_id),
]);

// 系统配置（存储聚水潭API Token等全局配置）
export const systemConfigs = pgTable("system_configs", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: text("value"),
  description: varchar("description", { length: 500 }),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==================== 资质中心 ====================

// CPC 资质证书
export const cpcCertificates = pgTable("cpc_certificates", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  product_id: varchar("product_id", { length: 36 }).notNull(),
  color: varchar("color", { length: 100 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("applying"), // applying | valid
  expires_at: date("expires_at"),
  attachment_url: varchar("attachment_url", { length: 500 }),
  attachment_name: varchar("attachment_name", { length: 300 }),
  remark: varchar("remark", { length: 500 }),
  company_id: varchar("company_id", { length: 36 }),
  brand_id: varchar("brand_id", { length: 36 }),
  created_by: varchar("created_by", { length: 36 }),
  updated_by: varchar("updated_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("cpc_certificates_product_color_uk").on(table.product_id, table.color),
  index("cpc_certificates_status_idx").on(table.status, table.expires_at),
  index("cpc_certificates_company_idx").on(table.company_id),
  index("cpc_certificates_brand_idx").on(table.brand_id),
]);

// ==================== Temu 运营 ====================

// Temu SKU 扩展信息
export const temuSkuExt = pgTable("temu_sku_ext", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  shop_product_variant_id: varchar("shop_product_variant_id", { length: 36 }).notNull(),
  supply_price: numeric("supply_price", { precision: 12, scale: 2 }),
  biz_status: varchar("biz_status", { length: 20 }).notNull().default("on_sale"), // on_sale | out_of_stock | slow_moving | clearance
  first_order_date: date("first_order_date"),
  cert_expires_at: date("cert_expires_at"),
  is_set: boolean("is_set").notNull().default(false),
  set_count: integer("set_count").default(1),
  title_keywords: varchar("title_keywords", { length: 300 }),
  category: varchar("category", { length: 100 }),
  created_by: varchar("created_by", { length: 36 }),
  updated_by: varchar("updated_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("temu_sku_ext_spv_id_uk").on(table.shop_product_variant_id),
  index("temu_sku_ext_biz_status_idx").on(table.biz_status),
  index("temu_sku_ext_cert_expires_idx").on(table.cert_expires_at),
]);

// Temu 店铺周度数据
export const temuWeeklyReports = pgTable("temu_weekly_reports", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  store_id: varchar("store_id", { length: 36 }).notNull(),
  week_start: date("week_start").notNull(),
  settlement_amount: numeric("settlement_amount", { precision: 14, scale: 2 }).default("0"),
  purchase_cost: numeric("purchase_cost", { precision: 14, scale: 2 }).default("0"),
  freight_cost: numeric("freight_cost", { precision: 14, scale: 2 }).default("0"),
  packaging_cost: numeric("packaging_cost", { precision: 14, scale: 2 }).default("0"),
  penalty_stockout: numeric("penalty_stockout", { precision: 14, scale: 2 }).default("0"),
  penalty_delay: numeric("penalty_delay", { precision: 14, scale: 2 }).default("0"),
  penalty_quality: numeric("penalty_quality", { precision: 14, scale: 2 }).default("0"),
  penalty_ip: numeric("penalty_ip", { precision: 14, scale: 2 }).default("0"),
  received_amount: numeric("received_amount", { precision: 14, scale: 2 }).default("0"),
  on_sale_sku_count: integer("on_sale_sku_count").default(0),
  out_of_stock_sku_count: integer("out_of_stock_sku_count").default(0),
  active_sku_count: integer("active_sku_count").default(0),
  inventory_amount: numeric("inventory_amount", { precision: 14, scale: 2 }).default("0"),
  slow_moving_amount: numeric("slow_moving_amount", { precision: 14, scale: 2 }).default("0"),
  new_submitted_count: integer("new_submitted_count").default(0),
  approved_count: integer("approved_count").default(0),
  fluct_notes: text("fluct_notes"),
  status: varchar("status", { length: 20 }).notNull().default("draft"), // draft | submitted
  submitted_at: timestamp("submitted_at", { withTimezone: true }),
  created_by: varchar("created_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("temu_weekly_reports_store_week_uk").on(table.store_id, table.week_start),
  index("temu_weekly_reports_status_idx").on(table.status),
]);

// Temu SKU 周度数据
export const temuSkuWeekly = pgTable("temu_sku_weekly", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  spv_id: varchar("spv_id", { length: 36 }).notNull(),
  store_id: varchar("store_id", { length: 36 }).notNull(),
  week_start: date("week_start").notNull(),
  weekly_sales: integer("weekly_sales").default(0),
  stock_qty: integer("stock_qty").default(0),
  stock_age_days: integer("stock_age_days").default(0),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("temu_sku_weekly_spv_week_uk").on(table.spv_id, table.week_start),
  index("temu_sku_weekly_store_week_idx").on(table.store_id, table.week_start),
]);

// Temu 异常单
export const temuExceptions = pgTable("temu_exceptions", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  exception_no: varchar("exception_no", { length: 50 }).notNull(),
  store_id: varchar("store_id", { length: 36 }).notNull(),
  level: varchar("level", { length: 10 }).notNull().default("P3"), // P1 | P2 | P3
  type: varchar("type", { length: 50 }).notNull(),
  spv_id: varchar("spv_id", { length: 36 }),
  amount: numeric("amount", { precision: 14, scale: 2 }),
  occurred_at: timestamp("occurred_at", { withTimezone: true }),
  description: text("description"),
  attachment_urls: jsonb("attachment_urls"),
  source: varchar("source", { length: 20 }).notNull().default("manual"), // manual | auto
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | processing | closed
  handle_plan: text("handle_plan"),
  handle_result: text("handle_result"),
  closed_by: varchar("closed_by", { length: 36 }),
  closed_at: timestamp("closed_at", { withTimezone: true }),
  supervisor_comment: text("supervisor_comment"),
  created_by: varchar("created_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("temu_exceptions_exception_no_uk").on(table.exception_no),
  index("temu_exceptions_store_idx").on(table.store_id),
  index("temu_exceptions_status_idx").on(table.status, table.level),
]);
