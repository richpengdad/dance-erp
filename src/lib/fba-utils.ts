/**
 * FBA 发货管理 - 工具函数
 * SKU 映射 + 单位换算 + 发货单号生成
 */

/**
 * 店铺 SKU → 原产品 SKU 映射
 * 规则：去掉尾部 -DR, -DR-A, -DR-ET, -DRN, -DRA 等后缀
 */
export function mapShopSkuToOriginalSku(merchantSku: string): string {
  return merchantSku
    .replace(/-DR-[A-Z]+$/, '')  // 去掉 -DR-A, -DR-ET 等
    .replace(/-DR[A-Z]?$/, '')   // 去掉 -DR, -DRA, -DRN 等
    .replace(/-DR$/, '');        // 最后兜底去掉 -DR
}

// ==================== 单位换算 ====================

const KG_TO_LB = 2.20462;
const CM_TO_IN = 0.393701;
const CM3_TO_IN3 = 0.0610237;

export function kgToLb(kg: number): number {
  return Math.round(kg * KG_TO_LB * 100) / 100;
}

export function cmToIn(cm: number): number {
  return Math.round(cm * CM_TO_IN * 100) / 100;
}

export function calcVolumeCm3(length: number, width: number, height: number): number {
  return Math.round(length * width * height * 100) / 100;
}

export function calcVolumeIn3(lengthIn: number, widthIn: number, heightIn: number): number {
  return Math.round(lengthIn * widthIn * heightIn * 100) / 100;
}

// ==================== 发货单号生成 ====================

/**
 * 生成发货单号: FBA + 日期 + 3位序号
 * 例如: FBA20260910001
 */
export async function generateShipmentNo(client: ReturnType<typeof import('@/storage/database/supabase-client').getSupabaseClient>): Promise<string> {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const prefix = `FBA${dateStr}`;

  // 查询当天已有的最大序号
  const { data } = await client
    .from('fba_shipments')
    .select('shipment_no')
    .like('shipment_no', `${prefix}%`)
    .order('shipment_no', { ascending: false })
    .limit(1);

  let seq = 1;
  if (data && data.length > 0 && data[0].shipment_no) {
    const lastSeq = parseInt(data[0].shipment_no.slice(prefix.length), 10);
    if (!isNaN(lastSeq)) seq = lastSeq + 1;
  }

  return `${prefix}${String(seq).padStart(3, '0')}`;
}

// ==================== Excel 列名映射 ====================

/** 发货计划 Excel 列名 → 数据库字段 映射 */
export const EXCEL_COLUMN_MAP: Record<string, string> = {
  'FNSKU': 'fnsku',
  'Merchant SKU': 'merchant_sku',
  '产品': 'product_name',
  'ASIN': 'asin',
  'Price': 'price',
  'Inbound': 'inbound',
  'Available': 'available',
  'FC transfer': 'fc_transfer',
  '卫星仓': 'awd_stock',
  '总库存': 'total_stock',
  '30天销量': 'sales_30d',
  '可售天数': 'sellable_days',
  '预计补货数量': 'suggested_qty',
  '实际补货数量': 'actual_qty',
  '单箱数量': 'units_per_box',
  '总数量': 'total_qty',
  '包装盒': 'package_type',
};

/** 包装盒类型枚举 */
export const PACKAGE_TYPES = ['中盒', '大盒', '透明袋', '小盒'];
