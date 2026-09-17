import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate } from '@/lib/api';
import type { StoreProduct } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const storeIds = searchParams.get('storeIds') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');
    const userId = request.headers.get('x-user-id') || '';

    // Get user's store_ids for permission check
    let userStoreIds: string[] = [];
    let isAdmin = false;
    if (userId) {
      const { data: userStores } = await client
        .from('user_stores')
        .select('store_id')
        .eq('user_id', userId);
      userStoreIds = (userStores || []).map((us: { store_id: string }) => us.store_id);

      const { data: userRoles } = await client
        .from('user_roles')
        .select('role_id, roles(code)')
        .eq('user_id', userId);
      isAdmin = (userRoles || []).some((ur: { roles: { code: string }[] | null }) => ur.roles?.[0]?.code === 'super_admin');
    }

    let query = client
      .from('store_products')
      .select('*, store:stores(id, name, company:companies(id, name, code)), product:products(id, sku, name, name_en, category, brand:brands(id, name)), shop_product_variants(id, store_product_id, product_variant_id, shop_sku, sale_price, original_price, status, product_variant:product_variants(id, sku, name, attributes, is_active))', { count: 'exact' });

    if (search) {
      // Two-step search: first find product IDs matching SKU/name, then filter store_products
      const { data: matchingProducts, error: prodErr } = await client
        .from('products')
        .select('id')
        .or(`sku.ilike.%${search}%,name.ilike.%${search}%`);
      if (prodErr) throw new Error(prodErr.message);

      const productIds = (matchingProducts || []).map((p: { id: string }) => p.id);
      if (productIds.length > 0) {
        query = query.or(`listing_title.ilike.%${search}%,product_id.in.(${productIds.join(',')})`);
      } else {
        query = query.ilike('listing_title', `%${search}%`);
      }
    }
    if (status) {
      query = query.eq('status', status);
    }
    if (storeIds) {
      const ids = storeIds.split(',').filter(Boolean);
      if (ids.length === 1) {
        query = query.eq('store_id', ids[0]);
      } else {
        query = query.in('store_id', ids);
      }
    }

    query = query.order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    // Enrich with isEditable, variant_count, price_range
    const enriched = (data || []).map((sp: StoreProduct & { shop_product_variants?: Array<{ sale_price: string | null; original_price: string | null; status: string }> }) => {
      const variants = sp.shop_product_variants || [];
      const prices = variants.map((v) => v.sale_price).filter(Boolean) as string[];
      const minPrice = prices.length > 0 ? Math.min(...prices.map(Number)) : null;
      const maxPrice = prices.length > 0 ? Math.max(...prices.map(Number)) : null;
      const priceRange = minPrice !== null && maxPrice !== null
        ? (minPrice === maxPrice ? `${sp.currency} ${minPrice}` : `${sp.currency} ${minPrice} ~ ${maxPrice}`)
        : null;

      return {
        ...sp,
        variant_count: variants.length,
        price_range: priceRange,
        isEditable: isAdmin || userStoreIds.includes(sp.store_id),
      };
    });

    return paginate(enriched as StoreProduct[], count || 0, page, pageSize);
  } catch (e) {
    return fail((e as Error).message);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { store_id, product_id, listing_title, listing_url, currency, variants } = body;
    if (!store_id || !product_id) return fail('店铺和产品不能为空');

    // Get store's currency
    const { data: store } = await client.from('stores').select('currency').eq('id', store_id).maybeSingle();
    const storeCurrency = store?.currency || 'USD';

    // Check if store_product already exists
    const { data: existing } = await client
      .from('store_products')
      .select('id')
      .eq('store_id', store_id)
      .eq('product_id', product_id)
      .maybeSingle();

    let storeProductId: string;

    if (existing) {
      storeProductId = existing.id;
      // Update header
      const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (listing_title !== undefined) updateData.listing_title = listing_title || null;
      if (listing_url !== undefined) updateData.listing_url = listing_url || null;
      if (currency) updateData.currency = currency;
      await client.from('store_products').update(updateData).eq('id', storeProductId);
    } else {
      const { data: newSp, error: createErr } = await client
        .from('store_products')
        .insert({
          store_id,
          product_id,
          listing_title: listing_title || null,
          listing_url: listing_url || null,
          currency: currency || storeCurrency,
          status: 'pending',
        })
        .select('id')
        .single();
      if (createErr) throw new Error(createErr.message);
      storeProductId = newSp.id;
    }

    // Create shop_product_variants
    if (variants && Array.isArray(variants) && variants.length > 0) {
      // Delete existing variants for this store_product (if updating)
      if (existing) {
        await client.from('shop_product_variants').delete().eq('store_product_id', storeProductId);
      }

      const variantRecords = variants.map((v: { product_variant_id: string; shop_sku?: string; sale_price?: string; original_price?: string; status?: string }) => ({
        store_product_id: storeProductId,
        product_variant_id: v.product_variant_id,
        shop_sku: v.shop_sku || null,
        sale_price: v.sale_price || null,
        original_price: v.original_price || null,
        status: v.status || 'pending',
      }));

      const { error: variantErr } = await client
        .from('shop_product_variants')
        .insert(variantRecords);
      if (variantErr) throw new Error(variantErr.message);
    }

    return ok({ id: storeProductId }, existing ? '更新成功' : '上架成功');
  } catch (e) {
    return fail((e as Error).message);
  }
}
