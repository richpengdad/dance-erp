import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Platform } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('platforms').select('*', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,code.ilike.%${params.search}%`);
    }
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order('sort_order', { ascending: true }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Platform[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.code) {
      return fail('平台名称和编码为必填项');
    }

    const { data, error } = await client.from('platforms').insert({
      name: body.name,
      name_en: body.name_en || null,
      code: body.code,
      icon: body.icon || null,
      api_base_url: body.api_base_url || null,
      default_currency: body.default_currency || 'USD',
      region: body.region || null,
      is_system: false,
      is_active: body.is_active ?? true,
      sort_order: body.sort_order || 99,
      config: body.config || {},
    }).select();

    if (error) {
      if (error.code === '23505') return fail('平台编码已存在');
      throw new Error(error.message);
    }

    return ok(data[0] as Platform, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
