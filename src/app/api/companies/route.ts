import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Company } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('companies').select('*', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,code.ilike.%${params.search}%,legal_name.ilike.%${params.search}%`);
    }
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Company[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.code) {
      return fail('名称和编码为必填项');
    }

    const { data, error } = await client.from('companies').insert({
      name: body.name,
      code: body.code,
      legal_name: body.legal_name || null,
      tax_id: body.tax_id || null,
      address: body.address || null,
      contact_person: body.contact_person || null,
      contact_phone: body.contact_phone || null,
      is_active: body.is_active ?? true,
      remark: body.remark || null,
    }).select();

    if (error) {
      if (error.code === '23505') return fail('公司编码已存在');
      throw new Error(error.message);
    }

    return ok(data?.[0] as Company, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
