import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// POST /api/temu/skus/batch-status — 批量状态修改
export async function POST(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const body = await request.json();
  const { spv_ids, biz_status } = body;

  if (!Array.isArray(spv_ids) || spv_ids.length === 0) {
    return fail('请选择要修改的规格', 400);
  }

  const validStatuses = ['on_sale', 'out_of_stock', 'slow_moving', 'clearance'];
  if (!validStatuses.includes(biz_status)) {
    return fail('业务状态不合法', 400);
  }

  const client = getSupabaseClient();

  // 获取已有扩展记录
  const { data: existingExts } = await client
    .from('temu_sku_ext')
    .select('id, shop_product_variant_id')
    .in('shop_product_variant_id', spv_ids);

  const existingIds = new Set((existingExts || []).map(e => e.shop_product_variant_id));
  const newSpvIds = spv_ids.filter((id: string) => !existingIds.has(id));

  // 更新已有记录
  if (existingExts && existingExts.length > 0) {
    const { error } = await client
      .from('temu_sku_ext')
      .update({ biz_status, updated_by: userId, updated_at: new Date().toISOString() })
      .in('shop_product_variant_id', spv_ids);
    if (error) return fail(`批量更新失败: ${error.message}`, 500);
  }

  // 为没有扩展记录的创建默认扩展
  if (newSpvIds.length > 0) {
    const newRecords = newSpvIds.map((spvId: string) => ({
      shop_product_variant_id: spvId,
      biz_status,
      created_by: userId,
      updated_by: userId,
    }));
    const { error } = await client.from('temu_sku_ext').insert(newRecords);
    if (error) return fail(`批量创建失败: ${error.message}`, 500);
  }

  return ok({ updated: spv_ids.length });
}
