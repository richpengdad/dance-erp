import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Store } from '@/lib/types';

async function enrichWithOperators(store: Store) {
  const client = getSupabaseClient();
  const ids = (store.operator_ids || '').split(',').filter(Boolean);
  if (ids.length === 0) return store;

  const { data: users } = await client
    .from('sys_users')
    .select('id, display_name, username')
    .in('id', ids);
  return { ...store, operators: users || [] };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('stores')
      .select('*, company:companies(id, name, code), brand:brands(id, name), platform:platforms(id, name, code, icon)')
      .eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('店铺不存在', 404);

    const enriched = await enrichWithOperators(data as Store);
    return ok(enriched);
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
    if (body.name !== undefined) updateData.name = body.name;
    if (body.store_code !== undefined) updateData.store_code = body.store_code;
    if (body.jst_shop_id !== undefined) updateData.jst_shop_id = body.jst_shop_id || null;
    if (body.company_id !== undefined) updateData.company_id = body.company_id;
    if (body.brand_id !== undefined) updateData.brand_id = body.brand_id || null;
    if (body.platform_id !== undefined) updateData.platform_id = body.platform_id;
    if (body.operator_ids !== undefined) updateData.operator_ids = body.operator_ids;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.currency !== undefined) updateData.currency = body.currency;
    if (body.config !== undefined) updateData.config = body.config;

    const { data, error } = await client.from('stores').update(updateData).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('店铺不存在', 404);

    return ok(data[0] as Store, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { data, error } = await client.from('stores').update({ status: body.status, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('店铺不存在', 404);

    return ok(data[0] as Store, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: delete store_products
    await client.from('store_products').delete().eq('store_id', id);
    await client.from('price_simulations').delete().eq('store_id', id);

    const { error } = await client.from('stores').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
