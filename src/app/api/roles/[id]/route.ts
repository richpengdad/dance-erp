import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Role } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('roles').select('*, company:companies(id, name, code)').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('角色不存在', 404);

    // Get associated menu IDs
    const { data: roleMenus, error: rmError } = await client.from('role_menus').select('menu_id').eq('role_id', id);
    if (rmError) throw new Error(rmError.message);

    return ok({ ...data as Role, menu_ids: (roleMenus || []).map((rm: { menu_id: string }) => rm.menu_id) });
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
    if (body.code !== undefined) updateData.code = body.code;
    if (body.company_id !== undefined) updateData.company_id = body.company_id;
    if (body.data_scope !== undefined) updateData.data_scope = body.data_scope;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;

    const { data, error } = await client.from('roles').update(updateData).eq('id', id).select();
    if (error) {
      if (error.code === '23505') return fail('角色编码已存在');
      throw new Error(error.message);
    }
    if (!data?.length) return fail('角色不存在', 404);

    // Update menu associations
    if (body.menu_ids !== undefined) {
      await client.from('role_menus').delete().eq('role_id', id);
      const menuIds: string[] = body.menu_ids;
      if (menuIds.length > 0) {
        const records = menuIds.map((mid: string) => ({ role_id: id, menu_id: mid }));
        await client.from('role_menus').insert(records);
      }
    }

    return ok(data[0] as Role, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { data, error } = await client.from('roles').update({ is_active: body.is_active, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('角色不存在', 404);

    return ok(data[0] as Role, body.is_active ? '已启用' : '已停用');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: delete role relations
    await client.from('role_menus').delete().eq('role_id', id);
    await client.from('user_roles').delete().eq('role_id', id);

    const { error } = await client.from('roles').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
