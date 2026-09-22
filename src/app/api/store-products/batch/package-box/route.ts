import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';

// PUT /api/store-products/batch/package-box — batch set package box
export async function PUT(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { store_ids, categories, package_box_id } = body;
    if (!package_box_id) return fail('请选择包装盒');
    if (!store_ids || !Array.isArray(store_ids) || store_ids.length === 0) {
      return fail('请选择至少一个店铺');
    }

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    const isAdmin = isAdminUser(userId);

    // Build query
    let query = client
      .from('store_products')
      .update({ package_box_id, updated_at: new Date().toISOString() });

    // Store filter
    if (!isAdmin) {
      const userStoreIds = await getUserStoreIds(request);
      if (userStoreIds !== null) {
        const allowedStores = store_ids.filter((sid: string) => userStoreIds.includes(sid));
        if (allowedStores.length === 0) return fail('无权操作这些店铺的产品');
        query = query.in('store_id', allowedStores);
      } else {
        query = query.in('store_id', store_ids);
      }
    } else {
      query = query.in('store_id', store_ids);
    }

    // Category filter: filter by product's category via product_id
    if (categories && Array.isArray(categories) && categories.length > 0) {
      // First find product IDs matching these categories
      const { data: matchingProducts, error: prodErr } = await client
        .from('products')
        .select('id')
        .in('category', categories);

      if (prodErr) throw new Error(prodErr.message);

      const productIds = (matchingProducts || []).map((p: { id: string }) => p.id);
      if (productIds.length === 0) {
        return ok({ updated: 0 }, '没有匹配分类的产品');
      }
      query = query.in('product_id', productIds);
    }

    const { data, error } = await query.select('id');

    if (error) throw new Error(error.message);

    const updated = data?.length || 0;
    return ok({ updated }, `已更新 ${updated} 个店铺产品的包装盒配置`);
  } catch (e) {
    return fail((e as Error).message);
  }
}
