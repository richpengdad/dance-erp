import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';
import { ok, fail, paginate } from '@/lib/api';

// GET /api/temu/weekly-reports — 周报列表
export async function GET(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  const status = searchParams.get('status');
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

  // 数据范围
  if (!isAdminUser(userId)) {
    const userStoreIds = await getUserStoreIds(request);
    if (userStoreIds !== null) {
      storeIds = storeIds.filter(id => userStoreIds.includes(id));
    }
  }

  if (storeId) storeIds = storeIds.filter(id => id === storeId);
  if (storeIds.length === 0) return paginate([], 0, page, pageSize);

  let query = client
    .from('temu_weekly_reports')
    .select('*', { count: 'exact' })
    .in('store_id', storeIds)
    .order('week_start', { ascending: false });

  if (status) query = query.eq('status', status);

  const offset = (page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);
  if (error) return fail(`查询失败: ${error.message}`, 500);

  // 附加店铺名
  const storeMap = new Map((temuStores || []).map(s => [s.id, s.name]));
  const items = (data || []).map(item => ({
    ...item,
    store_name: storeMap.get(item.store_id) || '',
  }));

  return paginate(items, count || 0, page, pageSize);
}

// POST /api/temu/weekly-reports — 新增/暂存周报
export async function POST(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const body = await request.json();
  const { store_id, week_start } = body;

  if (!store_id || !week_start) return fail('店铺和周起始日期必填', 400);

  const client = getSupabaseClient();

  // 检查是否已存在
  const { data: existing } = await client
    .from('temu_weekly_reports')
    .select('id, status')
    .eq('store_id', store_id)
    .eq('week_start', week_start)
    .limit(1);

  if (existing && existing.length > 0) {
    if (existing[0].status === 'submitted') {
      return fail('该周报已提交，不可修改', 400);
    }
    // draft 状态则更新
    const { data, error } = await client
      .from('temu_weekly_reports')
      .update({
        settlement_amount: body.settlement_amount || 0,
        purchase_cost: body.purchase_cost || 0,
        freight_cost: body.freight_cost || 0,
        packaging_cost: body.packaging_cost || 0,
        penalty_stockout: body.penalty_stockout || 0,
        penalty_delay: body.penalty_delay || 0,
        penalty_quality: body.penalty_quality || 0,
        penalty_ip: body.penalty_ip || 0,
        received_amount: body.received_amount || 0,
        on_sale_sku_count: body.on_sale_sku_count || 0,
        out_of_stock_sku_count: body.out_of_stock_sku_count || 0,
        active_sku_count: body.active_sku_count || 0,
        inventory_amount: body.inventory_amount || 0,
        slow_moving_amount: body.slow_moving_amount || 0,
        new_submitted_count: body.new_submitted_count || 0,
        approved_count: body.approved_count || 0,
        fluct_notes: body.fluct_notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing[0].id)
      .select();
    if (error) return fail(`更新失败: ${error.message}`, 500);
    return ok(data[0]);
  }

  // 新建
  const { data, error } = await client
    .from('temu_weekly_reports')
    .insert({
      store_id,
      week_start,
      settlement_amount: body.settlement_amount || 0,
      purchase_cost: body.purchase_cost || 0,
      freight_cost: body.freight_cost || 0,
      packaging_cost: body.packaging_cost || 0,
      penalty_stockout: body.penalty_stockout || 0,
      penalty_delay: body.penalty_delay || 0,
      penalty_quality: body.penalty_quality || 0,
      penalty_ip: body.penalty_ip || 0,
      received_amount: body.received_amount || 0,
      on_sale_sku_count: body.on_sale_sku_count || 0,
      out_of_stock_sku_count: body.out_of_stock_sku_count || 0,
      active_sku_count: body.active_sku_count || 0,
      inventory_amount: body.inventory_amount || 0,
      slow_moving_amount: body.slow_moving_amount || 0,
      new_submitted_count: body.new_submitted_count || 0,
      approved_count: body.approved_count || 0,
      fluct_notes: body.fluct_notes || null,
      status: 'draft',
      created_by: userId,
    })
    .select();
  if (error) return fail(`创建失败: ${error.message}`, 500);
  return ok(data[0]);
}
