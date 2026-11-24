// ==================== Entity Types ====================

export interface Company {
  id: string;
  name: string;
  code: string;
  legal_name: string | null;
  tax_id: string | null;
  business_license: string | null;
  business_license_url?: string | null;
  is_active: boolean;
  remark: string | null;
  created_at: string;
  updated_at: string;
}

export interface Brand {
  id: string;
  name: string;
  name_en: string | null;
  logo: string | null;
  company_id: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  company?: Company;
}

export interface SysUser {
  id: string;
  username: string;
  email: string | null;
  phone: string | null;
  display_name: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  user_stores?: Array<{
    store_id: string;
    store?: Store;
  }>;
  user_roles?: Array<{
    role_id: string;
    role?: Role;
  }>;
}

export interface UserStore {
  id: string;
  user_id: string;
  store_id: string;
  created_at: string;
}

export interface Role {
  id: string;
  name: string;
  code: string;
  company_id: string | null;
  data_scope: 'self' | 'store' | 'all';
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  menus?: Menu[];
}

export interface Menu {
  id: string;
  parent_id: string | null;
  name: string;
  path: string | null;
  icon: string | null;
  component: string | null;
  sort_order: number;
  type: 'menu' | 'button' | 'data';
  permission_code: string | null;
  is_visible: boolean;
  created_at: string;
  updated_at: string;
  children?: Menu[];
}

export interface Platform {
  id: string;
  name: string;
  name_en: string | null;
  code: string;
  icon: string | null;
  api_base_url: string | null;
  default_currency: string;
  region: string | null;
  is_system: boolean;
  is_active: boolean;
  sort_order: number;
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface Store {
  id: string;
  name: string;
  store_code: string;
  jst_shop_id: string | null;
  link_mode: 'manual' | 'jushuitan';
  jst_synced_at: string | null;
  company_id: string;
  brand_id: string | null;
  platform_id: string;
  operator_ids: string | null;
  region: string | null;
  currency: string;
  status: 'active' | 'inactive' | 'suspended';
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  company?: Company;
  brand?: Brand;
  platform?: Platform;
  operators?: { id: string; display_name: string; username: string }[];
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  name_en: string | null;
  category: string | null;
  brand_id: string | null;
  company_id: string;
  description: string | null;
  images: string[] | null;
  attributes: Record<string, unknown> | null;
  cost_price: string | null;
  cost_currency: string;
  status: 'draft' | 'active' | 'inactive';
  mid_platform_id: string | null;
  sync_at: string | null;
  created_at: string;
  updated_at: string;
  brand?: Brand;
  company?: Company;
  variant_count?: number;
  store_count?: number;
  last_listed_at?: string | null;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  name: string | null;
  attributes: Record<string, unknown> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShopProductVariant {
  id: string;
  store_product_id: string;
  product_variant_id: string;
  shop_sku: string | null;
  sale_price: string | null;
  original_price: string | null;
  status: 'pending' | 'listed' | 'unlisted';
  sales_level: string;
  created_at: string;
  updated_at: string;
  product_variant?: ProductVariant;
}

export interface StoreProduct {
  id: string;
  store_id: string;
  product_id: string;
  platform_product_id: string | null;
  shop_spu: string | null;
  listing_title: string | null;
  listing_url: string | null;
  price: string | null;
  compare_at_price: string | null;
  currency: string;
  status: 'pending' | 'listed' | 'unlisted' | 'error';
  package_box_id: string | null;
  sales_level: string;
  last_sync_at: string | null;
  sync_error: string | null;
  created_at: string;
  updated_at: string;
  store?: Store;
  product?: Product;
  package_box?: PackageBox | null;
  shop_product_variants?: ShopProductVariant[];
  isEditable?: boolean;
  variant_count?: number;
  price_range?: string | null;
}

export interface PackageBox {
  id: string;
  name: string;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  weight_kg: string | null;
  brand_id: string | null;
  company_id: string;
  is_active: boolean;
  remark: string | null;
  created_at: string;
  updated_at: string;
  brand?: { id: string; name: string } | null;
}

export interface Currency {
  id: string;
  code: string;
  name: string;
  name_en: string | null;
  symbol: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface ExchangeRate {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: string;
  effective_date: string;
  source: 'manual' | 'import' | 'api';
  remark: string | null;
  created_at: string;
}

export interface Material {
  id: string;
  name: string;
  type: 'image' | 'video' | 'text';
  url: string | null;
  content: string | null;
  source: 'mid_platform' | 'local';
  mid_platform_id: string | null;
  product_id: string | null;
  brand_id: string | null;
  company_id: string;
  metadata: Record<string, unknown> | null;
  is_local_override: boolean;
  created_at: string;
  updated_at: string;
  company?: Company;
  brand?: Brand;
  product?: Product;
}

export interface PricingRule {
  id: string;
  name: string;
  rule_type: 'cost_plus' | 'fixed_margin' | 'tiered' | 'competitor';
  company_id: string;
  brand_id: string | null;
  platform_id: string | null;
  target_currency: string;
  config: PricingRuleConfig;
  is_active: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
  company?: Company;
  brand?: Brand;
  platform?: Platform;
}

export interface PricingRuleConfig {
  markup_percent?: number;
  fixed_margin?: number;
  tiers?: Array<{ min_qty: number; rate: number }>;
  rounding?: number;
  shipping_cost?: number;
  platform_fee_percent?: number;
}

export interface PriceSimulation {
  id: string;
  pricing_rule_id: string;
  product_id: string;
  store_id: string | null;
  cost_price: string;
  cost_currency: string;
  calculated_price: string;
  target_currency: string;
  exchange_rate: string | null;
  breakdown: Record<string, unknown> | null;
  is_applied: boolean;
  created_at: string;
}

export interface SyncLog {
  id: string;
  sync_type: 'FULL' | 'INCREMENTAL';
  target_table: string | null;
  company_id: string | null;
  total_count: number;
  success_count: number;
  fail_count: number;
  status: 'success' | 'partial' | 'failed';
  message: string | null;
  created_at: string;
}

// ==================== FBA 发货管理 ====================

export interface FbaShipment {
  id: string;
  shipment_no: string;
  shop_id: string;
  company_id: string;
  status: 'draft' | 'boxed' | 'picked_up' | 'arrived' | 'warehoused';
  plan_name: string;
  total_items: number;
  total_boxes: number;
  total_weight_kg: string | null;
  total_weight_lb: string | null;
  total_volume_cm3: string | null;
  total_volume_in3: string | null;
  original_excel: string | null;
  // 状态时间戳
  picked_up_at: string | null;
  arrived_at: string | null;
  warehoused_at: string | null;
  // 货代成本
  ship_date: string | null;
  ship_method: string | null;
  freight_pieces: number | null;
  chargeable_weight: string | null;
  freight_cost_name: string | null;
  freight_amount: string | null;
  freight_currency: string | null;
  freight_unit_price: string | null;
  freight_zipcode: string | null;
  warehouse_code: string | null;
  freight_remark: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  shop?: Store;
  items?: FbaShipmentItem[];
  boxes?: FbaShipmentBox[];
}

export interface FbaShipmentItem {
  id: string;
  shipment_id: string;
  fnsku: string | null;
  merchant_sku: string;
  product_name: string | null;
  asin: string | null;
  price: string | null;
  inbound: number;
  available: number;
  fc_transfer: number;
  awd_stock: number;
  total_stock: number;
  sales_30d: number;
  sellable_days: string | null;
  suggested_qty: number;
  actual_qty: number;
  units_per_box: number;
  total_qty: number;
  package_type: string | null;
  package_box_name?: string | null;
  product_id: string | null;
  variant_id: string | null;
  original_sku: string | null;
  mapping_status: 'pending' | 'mapped' | 'failed';
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface FbaShipmentBox {
  id: string;
  shipment_id: string;
  box_no: string;
  weight_kg: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  weight_lb: string | null;
  length_in: string | null;
  width_in: string | null;
  height_in: string | null;
  volume_cm3: string | null;
  volume_in3: string | null;
  items: Array<{ item_id: string; merchant_sku: string; original_sku: string | null; quantity: number }> | null;
  created_at: string;
  updated_at: string;
}

// ==================== 待办与提醒 ====================

export interface Todo {
  id: string;
  user_id: string;
  type: string;
  title: string;
  subtitle: string | null;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'completed' | 'ignored';
  action_type: 'confirm' | 'link' | 'form';
  link_url: string | null;
  form_fields: { fields: TodoField[]; submit_hint?: string } | null;
  context: Record<string, unknown> | null;
  due_at: string | null;
  source_type: string | null;
  source_id: string | null;
  action_result: Record<string, unknown> | null;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface TodoField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select';
  required: boolean;
  options?: string[];
}

export interface Reminder {
  id: string;
  user_id: string;
  type: string;
  title: string;
  content: string | null;
  link_url: string | null;
  source_type: string | null;
  source_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface WorkbenchSummary {
  todo_count: number;
  reminder_unread_count: number;
  todos: Todo[];
  reminders: Reminder[];
  active_shipments: Array<{
    id: string;
    shipment_no: string;
    status: string;
    total_boxes: number;
    created_at: string;
    shop?: { name: string } | null;
  }>;
  quick_stats: {
    active_stores: number;
    active_products: number;
    week_shipments: number;
    pending_mapping_skus: number;
  };
}

// ==================== 资质中心 ====================

export interface CpcCertificate {
  id: string;
  product_id: string;
  color: string;
  status: 'applying' | 'valid';
  expires_at: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  remark: string | null;
  company_id: string | null;
  brand_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  // 关联数据
  product?: Product;
  company?: Company;
  brand?: Brand;
  // 展示层推导字段
  display_status?: 'normal' | 'expired' | 'applying';
  days_to_expire?: number | null;
}

// ==================== Temu 运营 ====================

export interface TemuSkuExt {
  id: string;
  shop_product_variant_id: string;
  supply_price: number | null;
  biz_status: 'on_sale' | 'out_of_stock' | 'slow_moving' | 'clearance';
  first_order_date: string | null;
  cert_expires_at: string | null;
  is_set: boolean;
  set_count: number | null;
  title_keywords: string | null;
  category: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

// SKU 列表行（联查视图）
export interface TemuSkuListItem {
  spv_id: string;
  shop_sku: string | null;
  store_id: string;
  store_name: string;
  product_id: string;
  product_sku: string;
  product_name: string;
  cost_price: number | null;
  variant_id: string;
  variant_sku: string;
  attributes: Record<string, unknown> | null;
  // 扩展字段
  ext?: TemuSkuExt | null;
  cert_days_to_expire?: number | null;
}

export interface TemuWeeklyReport {
  id: string;
  store_id: string;
  week_start: string;
  settlement_amount: number;
  purchase_cost: number;
  freight_cost: number;
  packaging_cost: number;
  penalty_stockout: number;
  penalty_delay: number;
  penalty_quality: number;
  penalty_ip: number;
  received_amount: number;
  on_sale_sku_count: number;
  out_of_stock_sku_count: number;
  active_sku_count: number;
  inventory_amount: number;
  slow_moving_amount: number;
  new_submitted_count: number;
  approved_count: number;
  fluct_notes: string | null;
  status: 'draft' | 'submitted';
  submitted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // 关联
  store?: Store;
}

export interface TemuSkuWeekly {
  id: string;
  spv_id: string;
  store_id: string;
  week_start: string;
  weekly_sales: number;
  stock_qty: number;
  stock_age_days: number;
  created_at: string;
  updated_at: string;
}

export interface TemuException {
  id: string;
  exception_no: string;
  store_id: string;
  level: 'P1' | 'P2' | 'P3';
  type: string;
  spv_id: string | null;
  amount: number | null;
  occurred_at: string | null;
  description: string | null;
  attachment_urls: string[] | null;
  source: 'manual' | 'auto';
  status: 'pending' | 'processing' | 'closed';
  handle_plan: string | null;
  handle_result: string | null;
  closed_by: string | null;
  closed_at: string | null;
  supervisor_comment: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // 关联
  store?: Store;
}

// 看板指标
export interface TemuDashboardMetrics {
  gross_profit: number;
  gross_margin_rate: number;
  penalty_total: number;
  penalty_ratio: number;
  stockout_rate: number;
  sell_through_rate: number;
  inventory_turnover_days: number;
  slow_moving_ratio: number;
  new_approval_rate: number;
  target_achievement_rate: number | null;
}

export interface TemuDashboardData {
  store_id: string;
  store_name: string;
  week_start: string;
  metrics: TemuDashboardMetrics;
  prev_metrics?: TemuDashboardMetrics | null;
}

// ==================== API Response Types ====================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedData<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type PaginatedResponse<T> = ApiResponse<PaginatedData<T>>;
