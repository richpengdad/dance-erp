import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';
import { ok, fail, paginate } from '@/lib/api';

// GET /api/temu/skus — SKU 列表（联查 Temu 平台店铺映射 + 扩展字段）
export async function GET(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  const bizStatus = searchParams.get('biz_status');
  const search = searchParams.get('search');
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');

  const client = getSupabaseClient();

  // 1. 获取 Temu 平台的店铺 ID 列表
  const { data: temuStores } = await client
    .from('stores')
    .select('id, name, company_id')
    .eq('platform_id', (await client.from('platforms').select('id').eq('code', 'temu').limit(1)).data?.[0]?.id || '__none__');

  if (!temuStores || temuStores.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  // 数据范围过滤
  const isAdmin = isAdminUser(userId);
  let accessibleStoreIds: string[] = temuStores.map(s => s.id);

  if (!isAdmin) {
    const userStoreIds = await getUserStoreIds(request);
    if (userStoreIds === null) {
      // admin
    } else {
      accessibleStoreIds = temuStores.filter(s => userStoreIds.includes(s.id)).map(s => s.id);
    }
  }

  if (storeId) {
    accessibleStoreIds = accessibleStoreIds.filter(id => id === storeId);
  }

  if (accessibleStoreIds.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  // 2. 获取这些店铺的 store_products
  const { data: storeProducts } = await client
    .from('store_products')
    .select('id, store_id, product_id, shop_spu')
    .in('store_id', accessibleStoreIds);

  if (!storeProducts || storeProducts.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  const storeProductIds = storeProducts.map(sp => sp.id);
  const storeProductMap = new Map(storeProducts.map(sp => [sp.id, sp]));

  // 3. 获取 shop_product_variants
  const { data: spvs } = await client
    .from('shop_product_variants')
    .select('id, store_product_id, product_variant_id, shop_sku')
    .in('store_product_id', storeProductIds);

  if (!spvs || spvs.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  // 4. 获取 product_variants
  const variantIds = [...new Set(spvs.map(s => s.product_variant_id))];
  const { data: variants } = await client
    .from('product_variants')
    .select('id, product_id, sku, attributes')
    .in('id', variantIds);

  const variantMap = new Map((variants || []).map(v => [v.id, v]));

  // 5. 获取 products
  const productIds = [...new Set((variants || []).map(v => v.product_id))];
  const { data: products } = await client
    .from('products')
    .select('id, sku, name, cost_price, images')
    .in('id', productIds);

  const productMap = new Map((products || []).map(p => [p.id, p]));

  // 6. 获取扩展信息
  const spvIds = spvs.map(s => s.id);
  const { data: exts } = await client
    .from('temu_sku_ext')
    .select('*')
    .in('shop_product_variant_id', spvIds);

  const extMap = new Map((exts || []).map(e => [e.shop_product_variant_id, e]));

  // 7. 组装列表
  const storeMap = new Map(temuStores.map(s => [s.id, s]));
  let items = spvs.map(spv => {
    const sp = storeProductMap.get(spv.store_product_id);
    const variant = variantMap.get(spv.product_variant_id);
    const product = variant ? productMap.get(variant.product_id) : null;
    const store = sp ? storeMap.get(sp.store_id) : null;
    const ext = extMap.get(spv.id) || null;

    return {
      spv_id: spv.id,
      shop_sku: spv.shop_sku,
      store_id: sp?.store_id || '',
      store_name: store?.name || '',
      product_id: variant?.product_id || '',
      product_sku: product?.sku || '',
      product_name: product?.name || '',
      cost_price: product ? Number(product.cost_price) : null,
      variant_id: spv.product_variant_id,
      variant_sku: variant?.sku || '',
      attributes: variant?.attributes || null,
      ext,
    };
  });

  // 筛选
  if (bizStatus) {
    items = items.filter(item =>
      item.ext ? item.ext.biz_status === bizStatus : bizStatus === 'on_sale'
    );
  }

  if (search) {
    const lower = search.toLowerCase();
    items = items.filter(item =>
      item.product_sku.toLowerCase().includes(lower) ||
      item.product_name.toLowerCase().includes(lower) ||
      (item.shop_sku || '').toLowerCase().includes(lower)
    );
  }

  // 排序：有扩展的优先，然后按产品名
  items.sort((a, b) => a.product_name.localeCompare(b.product_name));

  const total = items.length;
  const start = (page - 1) * pageSize;
  const paged = items.slice(start, start + pageSize);

  return paginate(paged, total, page, pageSize);
}
