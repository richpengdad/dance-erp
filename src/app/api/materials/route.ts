import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Material } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('materials').select('*, brand:brands(id, name), company:companies(id, name), product:products(id, sku, name)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.brandId) query = query.eq('brand_id', params.brandId);
    if (params.type) query = query.eq('type', params.type);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Material[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.company_id) {
      return fail('素材名称和公司为必填项');
    }

    const { data, error } = await client.from('materials').insert({
      name: body.name,
      type: body.type || 'image',
      url: body.url || null,
      content: body.content || null,
      source: body.source || 'local',
      mid_platform_id: body.mid_platform_id || null,
      product_id: body.product_id || null,
      brand_id: body.brand_id || null,
      company_id: body.company_id,
      metadata: body.metadata || null,
      is_local_override: body.is_local_override ?? false,
    }).select();

    if (error) throw new Error(error.message);

    return ok(data[0] as Material, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
