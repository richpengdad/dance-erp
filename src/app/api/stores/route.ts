import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Store } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('stores').select('*, companies(id, name, code), brands(id, name), platforms(id, name, code, icon)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,store_code.ilike.%${params.search}%,seller_id.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.brandId) query = query.eq('brand_id', params.brandId);
    if (params.platformId) query = query.eq('platform_id', params.platformId);
    if (params.status) query = query.eq('status', params.status);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Store[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.store_code || !body.company_id || !body.platform_id) {
      return fail('店铺名称、编码、公司和平台为必填项');
    }

    const { data, error } = await client.from('stores').insert({
      name: body.name,
      store_code: body.store_code,
      company_id: body.company_id,
      brand_id: body.brand_id || null,
      platform_id: body.platform_id,
      seller_id: body.seller_id || null,
      region: body.region || null,
      currency: body.currency || 'USD',
      status: body.status || 'active',
      config: body.config || {},
    }).select();

    if (error) {
      if (error.code === '23505') return fail('店铺编码在该公司下已存在');
      throw new Error(error.message);
    }

    return ok(data[0] as Store, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
