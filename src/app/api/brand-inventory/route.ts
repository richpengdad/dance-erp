import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

interface StoreRow {
  id: string;
  name: string;
  platform_id: string;
  brand_id: string;
}

interface StoreProductRow {
  id: string;
  store_id: string;
  product_id: string;
  listing_title: string | null;
  shop_spu: string | null;
}

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  image_url: string | null;
  brand_id: string;
}

interface VariantRow {
  id: string;
  store_product_id: string;
  shop_sku: string | null;
  variant_id: string;
  price: number | null;
  status: string;
}

interface ProductVariantRow {
  id: string;
  product_id: string;
  sku: string;
  properties_value: string | null;
}

interface PlatformRow {
  id: string;
  name: string;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const brandId = searchParams.get('brand_id');
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    const supabase = getSupabaseClient();

    // 1. Get brands
    let brandQuery = supabase
      .from('brands')
      .select('id, name, name_en')
      .order('name');

    if (brandId) {
      brandQuery = brandQuery.eq('id', brandId);
    }

    const { data: brandList, error: brandError } = await brandQuery;
    if (brandError) throw brandError;
    if (!brandList || brandList.length === 0) {
      return NextResponse.json(ok({ items: [], total: 0, page, pageSize }));
    }

    // 2. Get stores for these brands
    const brandIds = brandList.map((b: { id: string }) => b.id);
    const { data: storeList, error: storeError } = await supabase
      .from('stores')
      .select('id, name, platform_id, brand_id')
      .in('brand_id', brandIds)
      .eq('status', 'active');

    if (storeError) throw storeError;

    // Group stores by brand
    const storesByBrand = new Map<string, StoreRow[]>();
    (storeList || []).forEach((s: StoreRow) => {
      if (!storesByBrand.has(s.brand_id)) {
        storesByBrand.set(s.brand_id, []);
      }
      storesByBrand.get(s.brand_id)!.push(s);
    });

    // 3. Get store_products for all stores
    const allStoreIds = (storeList || []).map((s: StoreRow) => s.id);
    let allStoreProducts: StoreProductRow[] = [];
    if (allStoreIds.length > 0) {
      const { data: spData, error: spError } = await supabase
        .from('store_products')
        .select('id, store_id, product_id, listing_title, shop_spu')
        .in('store_id', allStoreIds);
      if (spError) throw spError;
      allStoreProducts = (spData || []) as StoreProductRow[];
    }

    // Group store_products by product_id
    const spsByProduct = new Map<string, StoreProductRow[]>();
    allStoreProducts.forEach((sp: StoreProductRow) => {
      if (!spsByProduct.has(sp.product_id)) {
        spsByProduct.set(sp.product_id, []);
      }
      spsByProduct.get(sp.product_id)!.push(sp);
    });

    // 4. Get products for all product_ids
    const allProductIds = [...new Set(allStoreProducts.map((sp: StoreProductRow) => sp.product_id))];
    let productMap = new Map<string, ProductRow>();
    if (allProductIds.length > 0) {
      const { data: prodData, error: prodError } = await supabase
        .from('products')
        .select('id, sku, name, image_url, brand_id')
        .in('id', allProductIds);
      if (prodError) throw prodError;
      (prodData || []).forEach((p: ProductRow) => {
        productMap.set(p.id, p);
      });
    }

    // 5. Get shop_product_variants for all store_products
    const allSpIds = allStoreProducts.map((sp: StoreProductRow) => sp.id);
    let variantMap = new Map<string, VariantRow[]>();
    let allVariantIds: string[] = [];
    if (allSpIds.length > 0) {
      const { data: varData, error: varError } = await supabase
        .from('shop_product_variants')
        .select('id, store_product_id, shop_sku, variant_id, price, status')
        .in('store_product_id', allSpIds);
      if (varError) throw varError;
      (varData || []).forEach((v: VariantRow) => {
        if (!variantMap.has(v.store_product_id)) {
          variantMap.set(v.store_product_id, []);
        }
        variantMap.get(v.store_product_id)!.push(v);
        if (v.variant_id) allVariantIds.push(v.variant_id);
      });
    }

    // 6. Get product_variants for variant details
    let pvMap = new Map<string, ProductVariantRow>();
    if (allVariantIds.length > 0) {
      const { data: pvData, error: pvError } = await supabase
        .from('product_variants')
        .select('id, product_id, sku, properties_value')
        .in('id', [...new Set(allVariantIds)]);
      if (pvError) throw pvError;
      (pvData || []).forEach((pv: ProductVariantRow) => {
        pvMap.set(pv.id, pv);
      });
    }

    // 7. Get platforms
    const allPlatformIds = [...new Set((storeList || []).map((s: StoreRow) => s.platform_id))];
    let platformMap = new Map<string, PlatformRow>();
    if (allPlatformIds.length > 0) {
      const { data: platData, error: platError } = await supabase
        .from('platforms')
        .select('id, name')
        .in('id', allPlatformIds);
      if (platError) throw platError;
      (platData || []).forEach((p: PlatformRow) => {
        platformMap.set(p.id, p);
      });
    }

    // 8. Build result
    const items = brandList.map((brand: { id: string; name: string; name_en: string | null }) => {
      const brandStores = storesByBrand.get(brand.id) || [];
      const brandStoreIds = new Set(brandStores.map((s: StoreRow) => s.id));

      // Get all store_products for this brand's stores
      const brandSPs = allStoreProducts.filter((sp: StoreProductRow) => brandStoreIds.has(sp.store_id));

      // Group by product_id (SPU)
      const spuMap = new Map<string, {
        product_id: string;
        spu: string;
        name: string;
        image_url: string | null;
        store_count: number;
        store_names: string[];
        sku_count: number;
        price_min: number | null;
        price_max: number | null;
        platforms: string[];
      }>();

      brandSPs.forEach((sp: StoreProductRow) => {
        const product = productMap.get(sp.product_id);
        if (!product) return;

        if (!spuMap.has(sp.product_id)) {
          spuMap.set(sp.product_id, {
            product_id: sp.product_id,
            spu: product.sku,
            name: product.name,
            image_url: product.image_url,
            store_count: 0,
            store_names: [],
            sku_count: 0,
            price_min: null,
            price_max: null,
            platforms: [],
          });
        }

        const spuInfo = spuMap.get(sp.product_id)!;

        // Find store name
        const store = brandStores.find((s: StoreRow) => s.id === sp.store_id);
        if (store) {
          if (!spuInfo.store_names.includes(store.name)) {
            spuInfo.store_names.push(store.name);
            spuInfo.store_count++;
          }
          const platform = platformMap.get(store.platform_id);
          if (platform && !spuInfo.platforms.includes(platform.name)) {
            spuInfo.platforms.push(platform.name);
          }
        }

        // Get variants for this store_product
        const variants = variantMap.get(sp.id) || [];
        variants.forEach((v: VariantRow) => {
          if (v.variant_id) {
            const pv = pvMap.get(v.variant_id);
            if (pv) {
              spuInfo.sku_count++;
              if (v.price !== null && v.price > 0) {
                if (spuInfo.price_min === null || v.price < spuInfo.price_min) {
                  spuInfo.price_min = v.price;
                }
                if (spuInfo.price_max === null || v.price > spuInfo.price_max) {
                  spuInfo.price_max = v.price;
                }
              }
            }
          }
        });
      });

      const spus = Array.from(spuMap.values());

      // Calculate brand-level price range
      let brandPriceMin: number | null = null;
      let brandPriceMax: number | null = null;
      spus.forEach((spu: { price_min: number | null; price_max: number | null }) => {
        if (spu.price_min !== null) {
          if (brandPriceMin === null || spu.price_min < brandPriceMin) brandPriceMin = spu.price_min;
        }
        if (spu.price_max !== null) {
          if (brandPriceMax === null || spu.price_max > brandPriceMax) brandPriceMax = spu.price_max;
        }
      });

      return {
        brand_id: brand.id,
        brand_name: brand.name,
        brand_name_en: brand.name_en,
        store_count: brandStores.length,
        spu_count: spus.length,
        total_sku_count: spus.reduce((sum: number, s: { sku_count: number }) => sum + s.sku_count, 0),
        price_min: brandPriceMin,
        price_max: brandPriceMax,
        spus,
      };
    });

    // Filter out brands with no SPU
    const filteredItems = items.filter((item: { spu_count: number }) => item.spu_count > 0);

    // Pagination
    const total = filteredItems.length;
    const start = (page - 1) * pageSize;
    const pagedItems = filteredItems.slice(start, start + pageSize);

    return NextResponse.json(ok({
      items: pagedItems,
      total,
      page,
      pageSize,
    }));
  } catch (error) {
    console.error('Brand inventory API error:', error);
    return NextResponse.json(fail('获取品牌货盘数据失败'), { status: 500 });
  }
}
