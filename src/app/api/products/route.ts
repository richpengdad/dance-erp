import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Product } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('products').select('*, brand:brands(id, name), company:companies(id, name, code)', { count: 'exact' });

    if (params.search) {
      query = query.or(`sku.ilike.%${params.search}%,name.ilike.%${params.search}%,name_en.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.brandId) query = query.eq('brand_id', params.brandId);
    if (params.status) query = query.eq('status', params.status);
    if (params.type) query = query.eq('category', params.type);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as Product[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.sku || !body.name || !body.company_id) {
      return fail('SKU、名称和公司为必填项');
    }

    const { data, error } = await client.from('products').insert({
      sku: body.sku,
      name: body.name,
      name_en: body.name_en || null,
      category: body.category || null,
      brand_id: body.brand_id || null,
      company_id: body.company_id,
      description: body.description || null,
      images: body.images || null,
      attributes: body.attributes || null,
      cost_price: body.cost_price || null,
      cost_currency: body.cost_currency || 'CNY',
      status: body.status || 'draft',
    }).select();

    if (error) {
      if (error.code === '23505') return fail('SKU在该公司下已存在');
      throw new Error(error.message);
    }

    return ok(data[0] as Product, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
