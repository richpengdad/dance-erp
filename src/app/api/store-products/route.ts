import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { StoreProduct } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('store_products').select('*, store:stores(id, name, store_code, platform:platforms(id, name, icon)), product:products(id, sku, name, name_en, cost_price, cost_currency, images)', { count: 'exact' });

    if (params.companyId) query = query.eq('stores.company_id', params.companyId);
    if (params.status) query = query.eq('status', params.status);
    if (params.search) {
      query = query.or('listing_title.ilike.%' + params.search + '%,products.sku.ilike.%' + params.search + '%,products.name.ilike.%' + params.search + '%');
    }

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as StoreProduct[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.store_id || !body.product_id) {
      return fail('店铺和产品为必填项');
    }

    const { data, error } = await client.from('store_products').insert({
      store_id: body.store_id,
      product_id: body.product_id,
      platform_product_id: body.platform_product_id || null,
      listing_title: body.listing_title || null,
      listing_url: body.listing_url || null,
      price: body.price || null,
      compare_at_price: body.compare_at_price || null,
      currency: body.currency || 'USD',
      stock_qty: body.stock_qty || 0,
      status: body.status || 'pending',
    }).select();

    if (error) {
      if (error.code === '23505') return fail('该产品已在店铺中');
      throw new Error(error.message);
    }

    return ok(data[0] as StoreProduct, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
