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
  created_at: string;
  updated_at: string;
  product_variant?: ProductVariant;
}

export interface StoreProduct {
  id: string;
  store_id: string;
  product_id: string;
  platform_product_id: string | null;
  listing_title: string | null;
  listing_url: string | null;
  price: string | null;
  compare_at_price: string | null;
  currency: string;
  status: 'pending' | 'listed' | 'unlisted' | 'error';
  last_sync_at: string | null;
  sync_error: string | null;
  created_at: string;
  updated_at: string;
  store?: Store;
  product?: Product;
  shop_product_variants?: ShopProductVariant[];
  isEditable?: boolean;
  variant_count?: number;
  price_range?: string | null;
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
