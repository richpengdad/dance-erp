import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';
import { ok, fail, paginate } from '@/lib/api';
import * as XLSX from 'xlsx';

// GET /api/temu/sku-weekly — SKU 周度数据列表
export async function GET(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  const weekStart = searchParams.get('week_start');
  const search = searchParams.get('search');
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');

  const client = getSupabaseClient();

  // 获取 Temu 平台店铺
  const { data: temuPlatform } = await client
    .from('platforms')
    .select('id')
    .eq('code', 'temu')
    .limit(1);

  if (!temuPlatform || temuPlatform.length === 0) return paginate([], 0, page, pageSize);

  const { data: temuStores } = await client
    .from('stores')
    .select('id, name')
    .eq('platform_id', temuPlatform[0].id);

  let storeIds = (temuStores || []).map(s => s.id);
  if (!isAdminUser(userId)) {
    const userStoreIds = await getUserStoreIds(request);
    if (userStoreIds !== null) storeIds = storeIds.filter(id => userStoreIds.includes(id));
  }
  if (storeId) storeIds = storeIds.filter(id => id === storeId);
  if (storeIds.length === 0) return paginate([], 0, page, pageSize);

  let query = client
    .from('temu_sku_weekly')
    .select('*', { count: 'exact' })
    .in('store_id', storeIds)
    .order('week_start', { ascending: false });

  if (weekStart) query = query.eq('week_start', weekStart);

  const offset = (page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);
  if (error) return fail(`查询失败: ${error.message}`, 500);

  return paginate(data || [], count || 0, page, pageSize);
}

// POST /api/temu/sku-weekly — Excel 导入 SKU 周度数据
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

  // 获取 Temu 店铺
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

  const storeNameMap = new Map((temuStores || []).map(s => [s.name, s.id]));

  // 获取所有 Temu shop_product_variants
  const { data: storeProducts } = await client
    .from('store_products')
    .select('id, store_id')
    .in('store_id', (temuStores || []).map(s => s.id));

  const { data: spvs } = await client
    .from('shop_product_variants')
    .select('id, shop_sku, store_product_id')
    .in('store_product_id', (storeProducts || []).map(sp => sp.id));

  // 构建 店铺名+shop_sku -> {spvId, storeId}
  const spStoreMap = new Map<string, string>();
  (storeProducts || []).forEach(sp => spStoreMap.set(sp.id, sp.store_id));

  const skuMap = new Map<string, { spvId: string; storeId: string }>();
  (spvs || []).forEach(spv => {
    const storeId = spStoreMap.get(spv.store_product_id);
    const storeName = (temuStores || []).find(s => s.id === storeId)?.name || '';
    if (spv.shop_sku && storeName) {
      skuMap.set(`${storeName}|||${spv.shop_sku}`, { spvId: spv.id, storeId: storeId || '' });
    }
  });

  let matchedCount = 0;
  let unmatchedCount = 0;
  const unmatchedRows: Record<string, unknown>[] = [];
  const upserts: Array<Record<string, unknown>> = [];

  for (const row of rows) {
    const storeName = String(row['店铺'] || '').trim();
    const shopSku = String(row['Temu SKU'] || '').trim();
    const weekStart = String(row['周起始日期'] || '').trim();
    const key = `${storeName}|||${shopSku}`;

    const match = skuMap.get(key);
    if (!match || !weekStart) {
      unmatchedCount++;
      unmatchedRows.push(row);
      continue;
    }

    upserts.push({
      spv_id: match.spvId,
      store_id: match.storeId,
      week_start: weekStart,
      weekly_sales: Number(row['周销量']) || 0,
      stock_qty: Number(row['期末库存']) || 0,
      stock_age_days: Number(row['库龄']) || 0,
    });
    matchedCount++;
  }

  // 逐条 upsert（同 spv_id + week_start 唯一）
  for (const item of upserts) {
    const { data: existing } = await client
      .from('temu_sku_weekly')
      .select('id')
      .eq('spv_id', item.spv_id)
      .eq('week_start', item.week_start)
      .limit(1);

    if (existing && existing.length > 0) {
      await client.from('temu_sku_weekly')
        .update({ ...item, updated_at: new Date().toISOString() })
        .eq('id', existing[0].id);
    } else {
      await client.from('temu_sku_weekly').insert(item);
    }
  }

  // 写 import_logs
  try {
    await client.from('import_logs').insert({
      type: 'temu_sku_weekly',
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
