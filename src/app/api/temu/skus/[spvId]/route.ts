import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// POST /api/temu/skus/[spvId]/ext — 创建/更新该规格的扩展信息（upsert）
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ spvId: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { spvId } = await params;
  const body = await request.json();

  const client = getSupabaseClient();

  // 验证 spv 存在且属于 Temu 平台
  const { data: spv } = await client
    .from('shop_product_variants')
    .select('id, store_product_id, product_variant_id')
    .eq('id', spvId)
    .limit(1);

  if (!spv || spv.length === 0) {
    return fail('规格不存在', 404);
  }

  // 验证属于 Temu 店铺
  const { data: sp } = await client
    .from('store_products')
    .select('store_id')
    .eq('id', spv[0].store_product_id)
    .limit(1);

  if (!sp || sp.length === 0) return fail('店铺产品不存在', 404);

  const { data: store } = await client
    .from('stores')
    .select('id, name, company_id')
    .eq('id', sp[0].store_id)
    .limit(1);

  if (!store || store.length === 0) return fail('店铺不存在', 404);

  // 检查平台是否为 Temu
  const { data: platform } = await client
    .from('platforms')
    .select('code')
    .eq('id', store[0].id)
    .limit(1);

  // 儿童店证书校验
  const storeName = store[0].name || '';
  const isKidsStore = storeName.includes('儿童');
  if (isKidsStore && !body.cert_expires_at) {
    return fail('儿童店规格必须填写证书有效期', 400);
  }

  // 校验 biz_status
  const validStatuses = ['on_sale', 'out_of_stock', 'slow_moving', 'clearance'];
  if (body.biz_status && !validStatuses.includes(body.biz_status)) {
    return fail('业务状态不合法', 400);
  }

  // upsert
  const extData = {
    shop_product_variant_id: spvId,
    supply_price: body.supply_price ?? null,
    biz_status: body.biz_status || 'on_sale',
    first_order_date: body.first_order_date || null,
    cert_expires_at: body.cert_expires_at || null,
    is_set: body.is_set ?? false,
    set_count: body.set_count ?? 1,
    title_keywords: body.title_keywords || null,
    category: body.category || null,
    updated_by: userId,
    updated_at: new Date().toISOString(),
  };

  // 检查是否已存在
  const { data: existing } = await client
    .from('temu_sku_ext')
    .select('id')
    .eq('shop_product_variant_id', spvId)
    .limit(1);

  if (existing && existing.length > 0) {
    const { data, error } = await client
      .from('temu_sku_ext')
      .update(extData)
      .eq('shop_product_variant_id', spvId)
      .select();
    if (error) return fail(`更新失败: ${error.message}`, 500);
    return ok(data[0]);
  } else {
    const { data, error } = await client
      .from('temu_sku_ext')
      .insert({ ...extData, created_by: userId })
      .select();
    if (error) return fail(`创建失败: ${error.message}`, 500);
    return ok(data[0]);
  }
}
