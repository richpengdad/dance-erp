import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Role } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('roles').select('*, company:companies(id, name, code)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,code.ilike.%${params.search}%`);
    }
    if (params.companyId) {
      query = query.or(`company_id.eq.${params.companyId},company_id.is.null`);
    }
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Role[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name) {
      return fail('角色名称为必填项');
    }

    // Auto-generate role code if not provided
    const roleCode = body.code || `role_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    const { data, error } = await client.from('roles').insert({
      name: body.name,
      code: roleCode,
      company_id: body.company_id || null,
      data_scope: body.data_scope || 'self',
      description: body.description || null,
      is_active: body.is_active ?? true,
    }).select();

    if (error) {
      if (error.code === '23505') return fail('角色编码已存在');
      throw new Error(error.message);
    }

    const newRole = data[0] as Role;

    // Save menu associations
    if (body.menu_ids !== undefined && Array.isArray(body.menu_ids)) {
      const menuIds: string[] = body.menu_ids;
      if (menuIds.length > 0) {
        const records = menuIds.map((mid: string) => ({ role_id: newRole.id, menu_id: mid }));
        await client.from('role_menus').insert(records);
      }
    }

    return ok(newRole, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
