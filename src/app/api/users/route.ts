import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { SysUser } from '@/lib/types';
import { hashPassword, randomInitialPassword } from '@/lib/password';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('sys_users').select('*, user_stores(store_id, store:stores(id, name, company_id, company:companies(id, name, code))), user_roles(role_id, role:roles(id, name, code))', { count: 'exact' });

    if (params.search) {
      query = query.or(`username.ilike.%${params.search}%,display_name.ilike.%${params.search}%,email.ilike.%${params.search}%`);
    }
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as SysUser[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.username || !body.display_name) {
      return fail('登陆名和员工姓名为必填项');
    }

    // Generate random initial password if not provided
    const initialPassword = body.password || randomInitialPassword();
    const hashedPassword = await hashPassword(initialPassword);

    // Create user
    const { data: userData, error: userError } = await client.from('sys_users').insert({
      username: body.username,
      email: body.email || null,
      phone: body.phone || null,
      display_name: body.display_name,
      password_hash: hashedPassword,
      is_active: body.is_active ?? true,
    }).select();

    if (userError) {
      if (userError.code === '23505') return fail('登陆名已存在');
      throw new Error(userError.message);
    }

    const userId = userData[0].id;

    // Associate stores
    const storeIds: string[] = body.store_ids || [];
    if (storeIds.length > 0) {
      const records = storeIds.map((sid: string) => ({ user_id: userId, store_id: sid }));
      const { error: assocError } = await client.from('user_stores').insert(records);
      if (assocError) throw new Error(assocError.message);
    }

    // Associate roles
    const roleId: string | undefined = body.role_id;
    if (roleId) {
      const { error: roleError } = await client.from('user_roles').insert({ user_id: userId, role_id: roleId });
      if (roleError) throw new Error(roleError.message);
    }

    return ok({ ...userData[0], initial_password: initialPassword } as SysUser, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
