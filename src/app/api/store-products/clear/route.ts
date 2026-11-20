import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser, requireStoreAccess } from '@/lib/auth';

// GET: preview counts before clearing
export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');
    if (!shopId) return fail('缺少店铺ID');

    // Check store access
    if (!isAdminUser(userId)) {
      await requireStoreAccess(request, shopId);
    }

    const client = getSupabaseClient();

    const { data: store } = await client
      .from('stores')
      .select('id, name')
      .eq('id', shopId)
      .single();
    if (!store) return fail('店铺不存在');

    // Count shop_products
    const { count: productCount } = await client
      .from('store_products')
      .select('id', { count: 'exact', head: true })
      .eq('store_id', shopId);

    // Get shop_product_ids for variant count
    const { data: shopProducts } = await client
      .from('store_products')
      .select('id')
      .eq('store_id', shopId);

    const spIds = (shopProducts || []).map((sp: { id: string }) => sp.id);
    let variantCount = 0;
    if (spIds.length > 0) {
      const { count } = await client
        .from('shop_product_variants')
        .select('id', { count: 'exact', head: true })
        .in('store_product_id', spIds);
      variantCount = count || 0;
    }

    return ok({
      storeName: store.name,
      productCount: productCount || 0,
      variantCount,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return fail(`查询失败: ${msg}`);
  }
}

// POST: execute batch clear (physical delete via cascade)
export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const body = await request.json();
    const shopId = body.shopId as string;
    if (!shopId) return fail('缺少店铺ID');

    // Check store access
    if (!isAdminUser(userId)) {
      await requireStoreAccess(request, shopId);
    }

    const client = getSupabaseClient();

    const { data: store } = await client
      .from('stores')
      .select('id, name')
      .eq('id', shopId)
      .single();
    if (!store) return fail('店铺不存在');

    // Get all shop_product_ids for this store
    const { data: shopProducts } = await client
      .from('store_products')
      .select('id')
      .eq('store_id', shopId);

    const spIds = (shopProducts || []).map((sp: { id: string }) => sp.id);
    if (spIds.length === 0) {
      return ok({ clearedProducts: 0, clearedVariants: 0, storeName: store.name });
    }

    // Count variants before deleting
    const { count: variantCount } = await client
      .from('shop_product_variants')
      .select('id', { count: 'exact', head: true })
      .in('store_product_id', spIds);

    // Delete shop_product_variants first (no cascade in PostgREST)
    const { error: spvError } = await client
      .from('shop_product_variants')
      .delete()
      .in('store_product_id', spIds);
    if (spvError) throw new Error(`删除规格失败: ${spvError.message}`);

    // Then delete shop_products
    const { error: spError } = await client
      .from('store_products')
      .delete()
      .eq('store_id', shopId);
    if (spError) throw new Error(`删除产品失败: ${spError.message}`);

    return ok({
      storeName: store.name,
      clearedProducts: spIds.length,
      clearedVariants: variantCount || 0,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return fail(`清除失败: ${msg}`);
  }
}
