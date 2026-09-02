import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// Batch operations: distribute products to stores (铺货), batch price update, batch status update
export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();
    const action: string = body.action;

    if (!['distribute', 'price_update', 'status_update'].includes(action)) {
      return fail('不支持的操作类型');
    }

    if (action === 'distribute') {
      // 批量铺货: assign products to stores
      const productIds: string[] = body.product_ids || [];
      const storeIds: string[] = body.store_ids || [];
      if (!productIds.length || !storeIds.length) return fail('产品和店铺不能为空');

      const records: Array<{ store_id: string; product_id: string; currency: string; status: string }> = [];
      for (const storeId of storeIds) {
        for (const productId of productIds) {
          records.push({ store_id: storeId, product_id: productId, currency: 'USD', status: 'pending' });
        }
      }

      // Validate store IDs exist
      const { data: validStores } = await client.from('stores').select('id').in('id', storeIds);
      if (!validStores || validStores.length !== storeIds.length) {
        return fail('部分店铺ID不存在，请检查后重试', 400);
      }

      // Validate product IDs exist
      const { data: validProducts } = await client.from('products').select('id').in('id', productIds);
      if (!validProducts || validProducts.length !== productIds.length) {
        return fail('部分产品ID不存在，请检查后重试', 400);
      }

      const { data, error } = await client.from('store_products')
        .upsert(records, { onConflict: 'store_id,product_id', ignoreDuplicates: true })
        .select('id');

      if (error) throw new Error(error.message);

      return ok({ created: data?.length || 0 }, `批量铺货完成，共处理 ${records.length} 个关联`);
    }

    if (action === 'price_update') {
      // 批量改价
      const items: Array<{ id: string; price?: string | number; compare_at_price?: string | number }> = body.items || [];
      if (!items.length) return fail('改价列表不能为空');

      let updated = 0;
      for (const item of items) {
        const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (item.price !== undefined) updateData.price = item.price;
        if (item.compare_at_price !== undefined) updateData.compare_at_price = item.compare_at_price;

        const { error } = await client.from('store_products').update(updateData).eq('id', item.id);
        if (error) throw new Error(error.message);
        updated++;
      }

      return ok({ updated }, `批量改价完成，共更新 ${updated} 条`);
    }

    if (action === 'status_update') {
      // 批量状态维护
      const ids: string[] = body.ids || [];
      const status: string = body.status;
      if (!ids.length || !status) return fail('ID列表和状态不能为空');

      const { data, error } = await client.from('store_products')
        .update({ status, updated_at: new Date().toISOString() })
        .in('id', ids)
        .select('id');

      if (error) throw new Error(error.message);

      return ok({ updated: data?.length || 0 }, `批量状态更新完成，共更新 ${data?.length || 0} 条`);
    }

    return fail('未知操作');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
