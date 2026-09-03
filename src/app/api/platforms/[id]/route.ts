import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Platform } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('platforms').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('平台不存在', 404);

    return ok(data as Platform);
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
    if (body.code !== undefined) updateData.code = body.code;
    if (body.icon !== undefined) updateData.icon = body.icon;
    if (body.api_base_url !== undefined) updateData.api_base_url = body.api_base_url;
    if (body.default_currency !== undefined) updateData.default_currency = body.default_currency;
    if (body.region !== undefined) updateData.region = body.region;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;
    if (body.sort_order !== undefined) updateData.sort_order = body.sort_order;
    if (body.config !== undefined) updateData.config = body.config;

    const { data, error } = await client.from('platforms').update(updateData).eq('id', id).select();
    if (error) {
      if (error.code === '23505') return fail('平台编码已存在');
      throw new Error(error.message);
    }
    if (!data?.length) return fail('平台不存在', 404);

    return ok(data[0] as Platform, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { data, error } = await client.from('platforms').update({ is_active: body.is_active, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('平台不存在', 404);

    return ok(data[0] as Platform, body.is_active ? '已启用' : '已停用');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: nullify platform_id on related records
    await client.from('stores').update({ platform_id: null }).eq('platform_id', id);
    await client.from('pricing_rules').update({ platform_id: null }).eq('platform_id', id);

    const { error } = await client.from('platforms').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
