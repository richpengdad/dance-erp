import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Brand } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('brands').select('*, company:companies(id, name, code)').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('品牌不存在', 404);

    return ok(data as Brand);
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
    if (body.name_en !== undefined) updateData.name_en = body.name_en;
    if (body.logo !== undefined) updateData.logo = body.logo;
    if (body.company_id !== undefined) updateData.company_id = body.company_id;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;

    const { data, error } = await client.from('brands').update(updateData).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('品牌不存在', 404);

    return ok(data[0] as Brand, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { data, error } = await client.from('brands').update({ is_active: body.is_active, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('品牌不存在', 404);

    return ok(data[0] as Brand, body.is_active ? '已启用' : '已停用');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: nullify brand_id on related records
    await client.from('stores').update({ brand_id: null }).eq('brand_id', id);
    await client.from('products').update({ brand_id: null }).eq('brand_id', id);
    await client.from('materials').update({ brand_id: null }).eq('brand_id', id);
    await client.from('pricing_rules').update({ brand_id: null }).eq('brand_id', id);

    const { error } = await client.from('brands').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
