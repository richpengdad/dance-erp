import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { SysUser } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('sys_users')
      .select('*, user_companies(company_id, is_default, companies(id, name, code)), user_roles(role_id, roles(id, name, code))')
      .eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('用户不存在', 404);

    return ok(data as SysUser);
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
    if (body.username !== undefined) updateData.username = body.username;
    if (body.email !== undefined) updateData.email = body.email;
    if (body.phone !== undefined) updateData.phone = body.phone;
    if (body.display_name !== undefined) updateData.display_name = body.display_name;
    if (body.default_company_id !== undefined) updateData.default_company_id = body.default_company_id;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;

    const { data, error } = await client.from('sys_users').update(updateData).eq('id', id).select();
    if (error) {
      if (error.code === '23505') return fail('用户名已存在');
      throw new Error(error.message);
    }
    if (!data?.length) return fail('用户不存在', 404);

    // Update company associations
    if (body.company_ids !== undefined) {
      await client.from('user_companies').delete().eq('user_id', id);
      const companyIds: string[] = body.company_ids;
      if (companyIds.length > 0) {
        const records = companyIds.map((cid: string) => ({
          user_id: id,
          company_id: cid,
          is_default: cid === body.default_company_id,
        }));
        await client.from('user_companies').insert(records);
      }
    }

    // Update role associations
    if (body.role_ids !== undefined) {
      await client.from('user_roles').delete().eq('user_id', id);
      const roleIds: string[] = body.role_ids;
      if (roleIds.length > 0) {
        const records = roleIds.map((rid: string) => ({ user_id: id, role_id: rid }));
        await client.from('user_roles').insert(records);
      }
    }

    return ok(data[0] as SysUser, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { data, error } = await client.from('sys_users').update({ is_active: body.is_active, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('用户不存在', 404);

    return ok(data[0] as SysUser, body.is_active ? '已启用' : '已停用');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade: delete user relations
    await client.from('user_companies').delete().eq('user_id', id);
    await client.from('user_roles').delete().eq('user_id', id);

    const { error } = await client.from('sys_users').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
