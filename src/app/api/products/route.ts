import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { Product } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const url = new URL(request.url);
    const storeIds = url.searchParams.get('storeIds');
    const offset = (params.page - 1) * params.pageSize;

    // If storeIds is provided, first get the product_ids from store_products
    let productIds: string[] | null = null;
    if (storeIds) {
      const idArray = storeIds.split(',').map((s) => s.trim()).filter(Boolean);
      if (idArray.length > 0) {
        const { data: spData } = await client
          .from('store_products')
          .select('product_id')
          .in('store_id', idArray);
        productIds = [...new Set((spData || []).map((sp: { product_id: string }) => sp.product_id))];
        if (productIds.length === 0) {
          return paginate([], 0, params.page, params.pageSize);
        }
      }
    }

    let query = client.from('products').select('*, brand:brands(id, name), company:companies(id, name, code)', { count: 'exact' });

    if (params.search) {
      // Also search in product_variants.sku to find matching product IDs
      const { data: variantMatches } = await client
        .from('product_variants')
        .select('product_id')
        .ilike('sku', `%${params.search}%`);

      const variantProductIds = [...new Set((variantMatches || []).map((v: { product_id: string }) => v.product_id))];

      const orConditions = [
        `sku.ilike.%${params.search}%`,
        `name.ilike.%${params.search}%`,
        `name_en.ilike.%${params.search}%`,
      ];
      if (variantProductIds.length > 0) {
        orConditions.push(`id.in.(${variantProductIds.join(',')})`);
      }
      query = query.or(orConditions.join(','));
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.brandId) query = query.eq('brand_id', params.brandId);
    if (params.status) query = query.eq('status', params.status);
    if (params.type) query = query.eq('category', params.type);
    if (productIds) query = query.in('id', productIds);

    query = query.order(params.sortBy, { ascending: params.sortOrder === 'asc' }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    const products = (data as Product[]) || [];

    // Batch query: variant counts
    const allProductIds = products.map((p) => p.id);
    let variantCountMap: Record<string, number> = {};
    let storeCountMap: Record<string, number> = {};
    let lastListedMap: Record<string, string | null> = {};

    if (allProductIds.length > 0) {
      // Query product_variants for variant counts
      const { data: variantData } = await client
        .from('product_variants')
        .select('product_id')
        .in('product_id', allProductIds);

      variantCountMap = {};
      (variantData || []).forEach((v: { product_id: string }) => {
        variantCountMap[v.product_id] = (variantCountMap[v.product_id] || 0) + 1;
      });

      // Query store_products for store counts and last listed time
      const { data: storeData } = await client
        .from('store_products')
        .select('product_id, store_id, created_at')
        .in('product_id', allProductIds);

      storeCountMap = {};
      lastListedMap = {};
      (storeData || []).forEach((sp: { product_id: string; store_id: string; created_at: string }) => {
        const pid = sp.product_id;
        if (!storeCountMap[pid]) {
          storeCountMap[pid] = 0;
          lastListedMap[pid] = null;
        }
        storeCountMap[pid] += 1;
        if (sp.created_at) {
          const ts = new Date(sp.created_at).getTime();
          const current = lastListedMap[pid] ? new Date(lastListedMap[pid]!).getTime() : 0;
          if (ts > current) {
            lastListedMap[pid] = sp.created_at;
          }
        }
      });
    }

    // Merge aggregation fields into products
    const enriched = products.map((p) => ({
      ...p,
      variant_count: variantCountMap[p.id] || 0,
      store_count: storeCountMap[p.id] || 0,
      last_listed_at: lastListedMap[p.id] || null,
    }));

    return paginate(enriched, count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// Product data is read-only - local creation is disabled
export async function POST() {
  return fail('产品数据只读，禁止本地创建', 403);
}
