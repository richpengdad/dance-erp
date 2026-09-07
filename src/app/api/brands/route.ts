import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Brand } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('brands').select('*, company:companies(id, name, code)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,name_en.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Brand[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.company_id) {
      return fail('品牌名称和所属公司为必填项');
    }

    const { data, error } = await client.from('brands').insert({
      name: body.name,
      name_en: body.name_en || null,
      logo: body.logo || null,
      company_id: body.company_id,
      description: body.description || null,
      is_active: body.is_active ?? true,
    }).select();

    if (error) throw new Error(error.message);

    return ok(data?.[0] as Brand, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
