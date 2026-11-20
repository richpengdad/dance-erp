import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate } from '@/lib/api';
import type { StoreProduct } from '@/lib/types';
import { getUserStoreIds, isAdminUser, getCurrentUserId } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const storeIdsParam = searchParams.get('storeIds') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    // Get user's store IDs for permission filtering
    const userStoreIds = await getUserStoreIds(request);
    const userId = getCurrentUserId(request);
    const isAdmin = isAdminUser(userId);

    let query = client
      .from('store_products')
      .select('*, store:stores(id, name, company:companies(id, name, code)), product:products(id, sku, name, name_en, category, brand:brands(id, name)), shop_product_variants(id, store_product_id, product_variant_id, shop_sku, sale_price, original_price, status, product_variant:product_variants(id, sku, name, attributes, is_active))', { count: 'exact' });

    // Permission: non-admin users can only see their assigned stores
    if (!isAdmin && userStoreIds !== null) {
      if (userStoreIds.length === 0) {
        return paginate([], 0, page, pageSize);
      }
      query = query.in('store_id', userStoreIds);
    }

    if (search) {
      // B8: First find all matching store_product IDs, then filter by them for accurate count
      // Step 1: Find products matching SPU SKU/name
      const { data: matchingProducts, error: prodErr } = await client
        .from('products')
        .select('id')
        .or(`sku.ilike.%${search}%,name.ilike.%${search}%`);
      if (prodErr) throw new Error(prodErr.message);
      const productIds = (matchingProducts || []).map((p: { id: string }) => p.id);

      // Step 2: Find store_product IDs matching variant shop_sku
      const { data: matchingVariants, error: varErr } = await client
        .from('shop_product_variants')
        .select('store_product_id')
        .ilike('shop_sku', `%${search}%`);
      if (varErr) throw new Error(varErr.message);
      const spIdsByVariant = [...new Set((matchingVariants || []).map((v: { store_product_id: string }) => v.store_product_id))];

      // Step 3: Find store_product IDs matching listing_title
      const { data: matchingSpByTitle, error: titleErr } = await client
        .from('store_products')
        .select('id')
        .ilike('listing_title', `%${search}%`);
      if (titleErr) throw new Error(titleErr.message);
      const spIdsByTitle = (matchingSpByTitle || []).map((sp: { id: string }) => sp.id);

      // Step 4: Find store_product IDs by product_id match
      let spIdsByProduct: string[] = [];
      if (productIds.length > 0) {
        const { data: spByProduct, error: spProdErr } = await client
          .from('store_products')
          .select('id')
          .in('product_id', productIds);
        if (spProdErr) throw new Error(spProdErr.message);
        spIdsByProduct = (spByProduct || []).map((sp: { id: string }) => sp.id);
      }

      // Step 5: Union all matching IDs
      const allMatchingIds = [...new Set([...spIdsByVariant, ...spIdsByTitle, ...spIdsByProduct])];

      if (allMatchingIds.length === 0) {
        return paginate([], 0, page, pageSize);
      }
      query = query.in('id', allMatchingIds);
    }
    if (status) {
      query = query.eq('status', status);
    }
    // Additional filter by storeIds param (for admin or multi-store filtering)
    if (storeIdsParam) {
      const ids = storeIdsParam.split(',').filter(Boolean);
      if (ids.length === 1) {
        query = query.eq('store_id', ids[0]);
      } else if (ids.length > 1) {
        query = query.in('store_id', ids);
      }
    }

    query = query.order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    // Fetch package box info separately (avoid PostgREST schema cache issues)
    const pbIds = [...new Set((data || []).map((r: { package_box_id: string | null }) => r.package_box_id).filter(Boolean))] as string[];
    let pbMap: Record<string, { id: string; name: string; length_cm: string | null; width_cm: string | null; height_cm: string | null; weight_kg: string | null }> = {};
    if (pbIds.length > 0) {
      const { data: pbData } = await client
        .from('package_boxes')
        .select('id, name, length_cm, width_cm, height_cm, weight_kg')
        .in('id', pbIds);
      if (pbData) {
        pbMap = Object.fromEntries(pbData.map((p: { id: string; name: string; length_cm: string | null; width_cm: string | null; height_cm: string | null; weight_kg: string | null }) => [p.id, p]));
      }
    }
    const dataWithPb = (data || []).map((r: Record<string, unknown>) => ({
      ...r,
      package_box: r.package_box_id ? pbMap[r.package_box_id as string] || null : null,
    })) as (StoreProduct & { package_box?: { id: string; name: string; length_cm: string | null; width_cm: string | null; height_cm: string | null; weight_kg: string | null } | null; shop_product_variants?: Array<{ sale_price: string | null; original_price: string | null; status: string }> })[];

    // Enrich with isEditable, variant_count, price_range
    const enriched = dataWithPb.map((sp) => {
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
        isEditable: isAdmin || (userStoreIds !== null && userStoreIds.includes(sp.store_id)),
      };
    });

    return paginate(enriched as StoreProduct[], count || 0, page, pageSize);
  } catch (e) {
    return fail((e as Error).message);
  }
}

export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { store_id, product_id, listing_title, listing_url, currency, variants } = body;
    if (!store_id || !product_id) return fail('店铺和产品不能为空');

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: userStore } = await client
        .from('user_stores')
        .select('store_id')
        .eq('user_id', userId)
        .eq('store_id', store_id)
        .maybeSingle();
      if (!userStore) return fail('无权操作此店铺的产品', 403);
    }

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
