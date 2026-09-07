import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { StoreProduct } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('store_products')
      .select('*, store:stores(id, name), product:products(id, sku, name)')
      .eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('店铺产品不存在', 404);

    return ok(data as StoreProduct);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const fields = ['platform_product_id', 'listing_title', 'listing_url', 'price', 'compare_at_price', 'currency', 'stock_qty', 'status', 'sync_error'];
    for (const f of fields) {
      if (body[f] !== undefined) updateData[f] = body[f];
    }

    const { data, error } = await client.from('store_products').update(updateData).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('店铺产品不存在', 404);

    return ok(data[0] as StoreProduct, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { error } = await client.from('store_products').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
