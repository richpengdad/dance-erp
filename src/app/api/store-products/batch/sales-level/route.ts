import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, getUserStoreIds, isAdminUser } from '@/lib/auth';

// 批量设置销售等级
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { product_ids, sales_level, variant_ids } = body as {
      product_ids?: string[];
      sales_level: string;
      variant_ids?: string[];
    };

    if (!sales_level) {
      return fail('销售等级不能为空', 400);
    }

    const validLevels = ['爆款', '热销', '平销', '低销', '滞销', '清仓'];
    if (!validLevels.includes(sales_level)) {
      return fail('无效的销售等级', 400);
    }

    const client = getSupabaseClient();
    const userId = await getCurrentUserId(request);
    if (!userId) {
      return fail('未登录', 401);
    }
    const isAdmin = await isAdminUser(userId);
    const userStoreIds = await getUserStoreIds(request);

    let updatedProducts = 0;
    let updatedVariants = 0;

    // 批量更新产品级销售等级
    if (product_ids && product_ids.length > 0) {
      // 权限检查
      if (!isAdmin && userStoreIds) {
        const { data: products } = await client
          .from('store_products')
          .select('id, store_id')
          .in('id', product_ids);
        const forbidden = (products || []).some(
          (p: { store_id: string }) => !userStoreIds.includes(p.store_id)
        );
        if (forbidden) {
          return fail('无权限操作部分店铺的产品', 403);
        }
      }

      const { error: prodErr } = await client
        .from('store_products')
        .update({ sales_level })
        .in('id', product_ids);
      if (prodErr) throw prodErr;
      updatedProducts = product_ids.length;

      // 同时更新这些产品下的所有规格
      const { error: varErr } = await client
        .from('shop_product_variants')
        .update({ sales_level })
        .in('store_product_id', product_ids);
      if (varErr) throw varErr;
    }

    // 批量更新规格级销售等级
    if (variant_ids && variant_ids.length > 0) {
      const { error: varErr } = await client
        .from('shop_product_variants')
        .update({ sales_level })
        .in('id', variant_ids);
      if (varErr) throw varErr;
      updatedVariants = variant_ids.length;
    }

    return ok(
      { updatedProducts, updatedVariants },
      '销售等级更新成功'
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message || JSON.stringify(e);
    return fail(`更新失败: ${msg}`, 500);
  }
}
