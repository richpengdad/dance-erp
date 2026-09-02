import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Currency } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('currencies').select('*', { count: 'exact' });

    if (params.search) {
      query = query.or(`code.ilike.%${params.search}%,name.ilike.%${params.search}%`);
    }
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order('sort_order', { ascending: true }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Currency[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.code || !body.name) return fail('币种代码和名称为必填项');

    const { data, error } = await client.from('currencies').insert({
      code: body.code,
      name: body.name,
      name_en: body.name_en || null,
      symbol: body.symbol || null,
      is_active: body.is_active ?? true,
      sort_order: body.sort_order || 99,
    }).select();

    if (error) {
      if (error.code === '23505') return fail('币种代码已存在');
      throw new Error(error.message);
    }

    return ok(data[0] as Currency, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
