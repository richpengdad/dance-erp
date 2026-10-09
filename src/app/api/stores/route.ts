import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Store } from '@/lib/types';

async function enrichWithOperators(stores: Store[]): Promise<Store[]> {
  const client = getSupabaseClient();
  const allUserIds = stores.flatMap((s) => (s.operator_ids ? s.operator_ids.split(',').filter(Boolean) : []));
  const uniqueIds = [...new Set(allUserIds)];
  if (uniqueIds.length === 0) return stores;

  const { data: users } = await client
    .from('sys_users')
    .select('id, display_name, username')
    .in('id', uniqueIds);
  const userMap = new Map((users || []).map((u: { id: string; display_name: string; username: string }) => [u.id, u]));

  return stores.map((s) => ({
    ...s,
    operators: (s.operator_ids || '').split(',').filter(Boolean)
      .map((id) => userMap.get(id))
      .filter((u): u is { id: string; display_name: string; username: string } => u !== undefined),
  }));
}

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('stores').select('*, company:companies(id, name, code), brand:brands(id, name), platform:platforms(id, name, code, icon)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%,store_code.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.brandId) query = query.eq('brand_id', params.brandId);
    if (params.platformId) query = query.eq('platform_id', params.platformId);
    if (params.status) query = query.eq('status', params.status);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    const enriched = await enrichWithOperators((data as Store[]) || []);
    return paginate(enriched, count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.company_id || !body.platform_id) {
      return fail('店铺名称、公司和平台为必填项');
    }

    const { data, error } = await client.from('stores').insert({
      name: body.name,
      store_code: body.store_code || null,
      jst_shop_id: body.jst_shop_id || null,
      company_id: body.company_id,
      brand_id: body.brand_id || null,
      platform_id: body.platform_id,
      operator_ids: body.operator_ids || null,
      region: null,
      currency: body.currency || 'USD',
      status: body.status || 'active',
      config: body.config || {},
    }).select();

    if (error) throw new Error(error.message);

    return ok(data[0] as Store, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
