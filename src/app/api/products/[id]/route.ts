import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Product } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('products')
      .select('*, brand:brands(id, name), company:companies(id, name, code)')
      .eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('产品不存在', 404);

    return ok(data as Product);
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
    const fields = ['sku', 'name', 'name_en', 'category', 'brand_id', 'description', 'images', 'attributes', 'cost_price', 'cost_currency', 'status'];
    for (const f of fields) {
      if (body[f] !== undefined) updateData[f] = body[f];
    }

    const { data, error } = await client.from('products').update(updateData).eq('id', id).select();
    if (error) {
      if (error.code === '23505') return fail('SKU在该公司下已存在');
      throw new Error(error.message);
    }
    if (!data?.length) return fail('产品不存在', 404);

    return ok(data[0] as Product, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: delete related records
    await client.from('store_products').delete().eq('product_id', id);
    await client.from('materials').update({ product_id: null }).eq('product_id', id);
    await client.from('price_simulations').delete().eq('product_id', id);

    const { error } = await client.from('products').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
