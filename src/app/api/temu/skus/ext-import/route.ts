import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';
import * as XLSX from 'xlsx';

// POST /api/temu/skus/ext-import — Excel 批量更新扩展字段
export async function POST(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const formData = await request.formData();
  const file = formData.get('file') as File;
  if (!file) return fail('请上传文件', 400);

  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);

  if (rows.length === 0) return fail('文件无数据', 400);

  const client = getSupabaseClient();

  // 获取 Temu 平台店铺
  const { data: temuPlatform } = await client
    .from('platforms')
    .select('id')
    .eq('code', 'temu')
    .limit(1);

  if (!temuPlatform || temuPlatform.length === 0) return fail('Temu 平台未配置', 400);

  const { data: temuStores } = await client
    .from('stores')
    .select('id, name')
    .eq('platform_id', temuPlatform[0].id);

  const storeMap = new Map((temuStores || []).map(s => [s.name, s.id]));

  // 获取所有 shop_product_variants (Temu 平台)
  const { data: storeProducts } = await client
    .from('store_products')
    .select('id, store_id')
    .in('store_id', (temuStores || []).map(s => s.id));

  const { data: spvs } = await client
    .from('shop_product_variants')
    .select('id, shop_sku, store_product_id')
    .in('store_product_id', (storeProducts || []).map(sp => sp.id));

  // 构建 店铺名+shop_sku -> spv_id 的映射
  const spStoreMap = new Map<string, string>();
  const spvMap = new Map<string, string>();
  (storeProducts || []).forEach(sp => {
    spStoreMap.set(sp.id, sp.store_id);
  });
  (spvs || []).forEach(spv => {
    const storeId = spStoreMap.get(spv.store_product_id);
    const storeName = (temuStores || []).find(s => s.id === storeId)?.name || '';
    if (spv.shop_sku && storeName) {
      spvMap.set(`${storeName}|||${spv.shop_sku}`, spv.id);
    }
  });

  let matchedCount = 0;
  let unmatchedCount = 0;
  const unmatchedRows: Record<string, unknown>[] = [];
  const updates: Array<{ spvId: string; data: Record<string, unknown> }> = [];

  const validStatuses = ['on_sale', 'out_of_stock', 'slow_moving', 'clearance'];
  const statusMap: Record<string, string> = {
    '在售': 'on_sale', '断货': 'out_of_stock', '滞销': 'slow_moving', '清货': 'clearance',
  };

  for (const row of rows) {
    const storeName = String(row['店铺'] || '').trim();
    const shopSku = String(row['Temu SKU'] || '').trim();
    const key = `${storeName}|||${shopSku}`;

    const spvId = spvMap.get(key);
    if (!spvId) {
      unmatchedCount++;
      unmatchedRows.push(row);
      continue;
    }

    const statusRaw = String(row['状态'] || '').trim();
    const bizStatus = statusMap[statusRaw] || (validStatuses.includes(statusRaw) ? statusRaw : 'on_sale');

    updates.push({
      spvId,
      data: {
        supply_price: row['供货价'] ? Number(row['供货价']) : null,
        biz_status: bizStatus,
        first_order_date: row['首单日期'] ? String(row['首单日期']) : null,
        cert_expires_at: row['证书有效期'] ? String(row['证书有效期']) : null,
        is_set: String(row['是否套装'] || '').includes('是') || row['是否套装'] === true,
        set_count: row['套装件数'] ? Number(row['套装件数']) : 1,
        title_keywords: row['标题关键词'] ? String(row['标题关键词']) : null,
        category: row['类目'] ? String(row['类目']) : null,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      },
    });
    matchedCount++;
  }

  // 批量 upsert
  for (const { spvId, data } of updates) {
    const { data: existing } = await client
      .from('temu_sku_ext')
      .select('id')
      .eq('shop_product_variant_id', spvId)
      .limit(1);

    if (existing && existing.length > 0) {
      await client.from('temu_sku_ext').update(data).eq('shop_product_variant_id', spvId);
    } else {
      await client.from('temu_sku_ext').insert({ ...data, shop_product_variant_id: spvId, created_by: userId });
    }
  }

  // 写 import_logs
  try {
    await client.from('import_logs').insert({
      type: 'temu_sku_ext',
      file_name: file.name,
      total_rows: rows.length,
      matched_count: matchedCount,
      unmatched_count: unmatchedCount,
      unmatched_data: unmatchedRows.length > 0 ? unmatchedRows : null,
      status: unmatchedCount > 0 ? 'partial' : 'success',
      operator_id: userId,
    });
  } catch { /* ignore */ }

  return ok({ total: rows.length, matched: matchedCount, unmatched: unmatchedCount, unmatchedRows });
}
