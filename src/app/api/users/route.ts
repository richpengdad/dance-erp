import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { SysUser } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('sys_users').select('*, user_companies(company_id, is_default, companies(id, name, code)), user_roles(role_id, roles(id, name, code))', { count: 'exact' });

    if (params.search) {
      query = query.or(`username.ilike.%${params.search}%,display_name.ilike.%${params.search}%,email.ilike.%${params.search}%`);
    }
    if (params.companyId) {
      query = query.eq('default_company_id', params.companyId);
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
      return fail('用户名和显示名为必填项');
    }

    // Create user
    const { data: userData, error: userError } = await client.from('sys_users').insert({
      username: body.username,
      email: body.email || null,
      phone: body.phone || null,
      display_name: body.display_name,
      default_company_id: body.default_company_id || null,
      is_active: body.is_active ?? true,
    }).select();

    if (userError) {
      if (userError.code === '23505') return fail('用户名已存在');
      throw new Error(userError.message);
    }

    const userId = userData[0].id;

    // Associate companies
    const companyIds: string[] = body.company_ids || [];
    if (body.default_company_id && !companyIds.includes(body.default_company_id)) {
      companyIds.push(body.default_company_id);
    }

    if (companyIds.length > 0) {
      const records = companyIds.map((cid) => ({
        user_id: userId,
        company_id: cid,
        is_default: cid === body.default_company_id,
      }));
      const { error: assocError } = await client.from('user_companies').insert(records);
      if (assocError) throw new Error(assocError.message);
    }

    // Associate roles
    const roleIds: string[] = body.role_ids || [];
    if (roleIds.length > 0) {
      const records = roleIds.map((rid) => ({ user_id: userId, role_id: rid }));
      const { error: roleError } = await client.from('user_roles').insert(records);
      if (roleError) throw new Error(roleError.message);
    }

    return ok(userData[0] as SysUser, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
