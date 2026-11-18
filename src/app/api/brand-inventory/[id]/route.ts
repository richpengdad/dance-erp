import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

interface StoreRow {
  id: string;
  name: string;
  platform_id: string;
}

interface PlatformRow {
  id: string;
  name: string;
}

interface StoreProductRow {
  id: string;
  store_id: string;
  product_id: string;
  listing_title: string | null;
  shop_spu: string | null;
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: brandId } = await params;
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('product_id');

    const supabase = getSupabaseClient();

    // 1. Get brand info
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id, name, name_en')
      .eq('id', brandId)
      .single();
    if (brandError) throw brandError;

    // 2. Get stores for this brand
    const { data: storeList, error: storeError } = await supabase
      .from('stores')
      .select('id, name, platform_id')
      .eq('brand_id', brandId)
      .eq('status', 'active');
    if (storeError) throw storeError;

    const storeMap = new Map<string, StoreRow>();
    (storeList || []).forEach((s: StoreRow) => storeMap.set(s.id, s));

    // 3. Get store_products
    const storeIds = (storeList || []).map((s: StoreRow) => s.id);
    let storeProducts: StoreProductRow[] = [];
    if (storeIds.length > 0) {
      let spQuery = supabase
        .from('store_products')
        .select('id, store_id, product_id, listing_title, shop_spu')
        .in('store_id', storeIds);
      if (productId) {
        spQuery = spQuery.eq('product_id', productId);
      }
      const { data: spData, error: spError } = await spQuery;
      if (spError) throw spError;
      storeProducts = (spData || []) as StoreProductRow[];
    }

    // 4. Get products
    const productIds = [...new Set(storeProducts.map((sp: StoreProductRow) => sp.product_id))];
    let productMap = new Map<string, { id: string; sku: string; name: string; image_url: string | null }>();
    if (productIds.length > 0) {
      const { data: prodData, error: prodError } = await supabase
        .from('products')
        .select('id, sku, name, image_url')
        .in('id', productIds);
      if (prodError) throw prodError;
      (prodData || []).forEach((p: { id: string; sku: string; name: string; image_url: string | null }) => {
        productMap.set(p.id, p);
      });
    }

    // 5. Get shop_product_variants
    const spIds = storeProducts.map((sp: StoreProductRow) => sp.id);
    let variantMap = new Map<string, VariantRow[]>();
    let allVariantIds: string[] = [];
    if (spIds.length > 0) {
      const { data: varData, error: varError } = await supabase
        .from('shop_product_variants')
        .select('id, store_product_id, shop_sku, variant_id, price, status')
        .in('store_product_id', spIds);
      if (varError) throw varError;
      (varData || []).forEach((v: VariantRow) => {
        if (!variantMap.has(v.store_product_id)) {
          variantMap.set(v.store_product_id, []);
        }
        variantMap.get(v.store_product_id)!.push(v);
        if (v.variant_id) allVariantIds.push(v.variant_id);
      });
    }

    // 6. Get product_variants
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
    const platformIds = [...new Set((storeList || []).map((s: StoreRow) => s.platform_id))];
    let platformMap = new Map<string, PlatformRow>();
    if (platformIds.length > 0) {
      const { data: platData, error: platError } = await supabase
        .from('platforms')
        .select('id, name')
        .in('id', platformIds);
      if (platError) throw platError;
      (platData || []).forEach((p: PlatformRow) => platformMap.set(p.id, p));
    }

    // 8. Build SPU-level result with SKU details
    const spuMap = new Map<string, {
      product_id: string;
      spu: string;
      name: string;
      image_url: string | null;
      store_count: number;
      store_names: string[];
      platforms: string[];
      price_min: number | null;
      price_max: number | null;
      skus: Array<{
        sku: string;
        shop_sku: string | null;
        properties_value: string | null;
        stores: Array<{
          store_name: string;
          platform: string;
          shop_sku: string | null;
          price: number | null;
          status: string;
        }>;
      }>;
    }>();

    storeProducts.forEach((sp: StoreProductRow) => {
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
          platforms: [],
          price_min: null,
          price_max: null,
          skus: [],
        });
      }

      const spuInfo = spuMap.get(sp.product_id)!;
      const store = storeMap.get(sp.store_id);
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
            // Find or create SKU entry
            let skuEntry = spuInfo.skus.find((k) => k.sku === pv.sku);
            if (!skuEntry) {
              skuEntry = {
                sku: pv.sku,
                shop_sku: v.shop_sku,
                properties_value: pv.properties_value,
                stores: [],
              };
              spuInfo.skus.push(skuEntry);
            }

            if (store) {
              const platform = platformMap.get(store.platform_id);
              skuEntry.stores.push({
                store_name: store.name,
                platform: platform?.name || '-',
                shop_sku: v.shop_sku,
                price: v.price,
                status: v.status,
              });
            }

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

    return NextResponse.json(ok({
      brand_id: brandId,
      brand_name: brand.name,
      brand_name_en: brand.name_en,
      store_count: (storeList || []).length,
      spu_count: spus.length,
      spus,
    }));
  } catch (error) {
    console.error('Brand inventory detail API error:', error);
    return NextResponse.json(fail('获取品牌货盘详情失败'), { status: 500 });
  }
}
