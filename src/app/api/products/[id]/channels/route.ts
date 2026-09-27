import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, getUserStoreIds } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';

interface ChannelDetail {
  store_product_id: string;
  store_id: string;
  store_name: string;
  platform_code: string;
  platform_name: string;
  platform_icon: string;
  status: string;
  sync_error: string | null;
  currency: string;
  price_min: number | null;
  price_max: number | null;
  converted_min: number | null;
  converted_max: number | null;
  margin_pct: number | null;
  last_sync_at: string | null;
  variants: {
    id: string;
    shop_sku: string | null;
    sku: string | null;
    sale_price: string | null;
    converted_price: number | null;
    status: string;
  }[];
}

// Fetch real-time rates from frankfurter.app (single API call, inverse computation)
async function fetchRates(baseCurrency: string, neededCurrencies: string[]): Promise<Map<string, number>> {
  const rateMap = new Map<string, number>();
  const fromCurrencies = [...new Set(neededCurrencies.filter(c => c !== baseCurrency))];
  if (fromCurrencies.length === 0) return rateMap;

  try {
    const res = await fetch(
      `https://api.frankfurter.app/latest?from=${baseCurrency}&to=${fromCurrencies.join(',')}`,
      { signal: AbortSignal.timeout(8000), redirect: 'follow' }
    );
    if (res.ok) {
      const data = await res.json() as { rates: Record<string, number> };
      for (const [cur, baseToCur] of Object.entries(data.rates || {})) {
        if (baseToCur > 0) {
          rateMap.set(`${cur}->${baseCurrency}`, 1 / baseToCur);
        }
      }
    }
  } catch {
    // Rate fetch failed
  }
  return rateMap;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { id } = await params;
    const url = new URL(request.url);
    const baseCurrency = url.searchParams.get('base_currency') || 'CNY';
    const userStoreIds = await getUserStoreIds(request);
    const supabase = getSupabaseClient();

    // 1. Get product
    const { data: product, error: pErr } = await supabase
      .from('products')
      .select('id, sku, name, images, cost_price, cost_currency')
      .eq('id', id)
      .single();
    if (pErr) throw new Error(`product: ${pErr.message}`);

    // 2. Get store_products
    let spQuery = supabase
      .from('store_products')
      .select('id, store_id, product_id, price, currency, status, sync_error, last_sync_at')
      .eq('product_id', id);
    const { data: storeProducts, error: spErr } = await spQuery;
    if (spErr) throw new Error(`store_products: ${spErr.message}`);

    let sps = storeProducts || [];
    if (userStoreIds) {
      sps = sps.filter(sp => userStoreIds.includes(sp.store_id));
    }

    // 3. Get shop_product_variants + product_variants (for mid-platform SKU)
    const spIds = sps.map(sp => sp.id);
    let allVariants: {
      store_product_id: string; sale_price: string | null; status: string;
      shop_sku: string | null; id: string; product_variant_id: string;
    }[] = [];
    if (spIds.length > 0) {
      const { data: spvs } = await supabase
        .from('shop_product_variants')
        .select('id, store_product_id, sale_price, status, shop_sku, product_variant_id')
        .in('store_product_id', spIds);
      allVariants = spvs || [];
    }

    // Get mid-platform SKUs from product_variants
    const variantIds = [...new Set(allVariants.map(v => v.product_variant_id))];
    let variantSkuMap = new Map<string, string>();
    if (variantIds.length > 0) {
      const { data: pvs } = await supabase
        .from('product_variants')
        .select('id, sku')
        .in('id', variantIds);
      (pvs || []).forEach((pv: { id: string; sku: string }) => variantSkuMap.set(pv.id, pv.sku));
    }

    // 4. Get stores + platforms
    const storeIds = [...new Set(sps.map(sp => sp.store_id))];
    let storesMap = new Map<string, { name: string; platform_id: string; currency: string }>();
    let platformsMap = new Map<string, { code: string; name: string; icon: string }>();

    if (storeIds.length > 0) {
      const { data: stores } = await supabase
        .from('stores')
        .select('id, name, platform_id, currency')
        .in('id', storeIds);
      (stores || []).forEach((s: { id: string; name: string; platform_id: string; currency: string }) => {
        storesMap.set(s.id, { name: s.name, platform_id: s.platform_id, currency: s.currency });
      });

      const platformIds = [...new Set([...storesMap.values()].map(s => s.platform_id))];
      if (platformIds.length > 0) {
        const { data: platforms } = await supabase
          .from('platforms')
          .select('id, code, name, icon')
          .in('id', platformIds);
        (platforms || []).forEach((p: { id: string; code: string; name: string; icon: string }) => {
          platformsMap.set(p.id, { code: p.code, name: p.name, icon: p.icon });
        });
      }
    }

    // 5. Fetch rates
    const neededCurrencies = new Set<string>();
    neededCurrencies.add(baseCurrency);
    sps.forEach(sp => neededCurrencies.add(sp.currency));
    if (product.cost_currency) neededCurrencies.add(product.cost_currency);
    const rateMap = await fetchRates(baseCurrency, [...neededCurrencies]);

    function convert(amount: number, from: string): number | null {
      if (from === baseCurrency) return round2(amount);
      const rate = rateMap.get(`${from}->${baseCurrency}`);
      if (!rate) return null;
      return round2(amount * rate);
    }

    // Cost converted
    const costConverted = product.cost_price && Number(product.cost_price) > 0
      ? convert(Number(product.cost_price), product.cost_currency)
      : null;

    // 6. Build channel details
    const variantsBySP = new Map<string, typeof allVariants>();
    allVariants.forEach(v => {
      const arr = variantsBySP.get(v.store_product_id) || [];
      arr.push(v);
      variantsBySP.set(v.store_product_id, arr);
    });

    const channels: ChannelDetail[] = sps.map(sp => {
      const store = storesMap.get(sp.store_id);
      const platform = store ? platformsMap.get(store.platform_id) : null;
      const spvList = variantsBySP.get(sp.id) || [];

      // Price range
      const prices = spvList
        .filter(v => (v.status === 'active' || v.status === 'pending' || v.status === 'listed') && Number(v.sale_price) > 0)
        .map(v => Number(v.sale_price));

      let priceMin: number | null = null;
      let priceMax: number | null = null;
      if (prices.length > 0) {
        priceMin = round2(Math.min(...prices));
        priceMax = round2(Math.max(...prices));
      } else if (Number(sp.price) > 0) {
        priceMin = round2(Number(sp.price));
        priceMax = round2(Number(sp.price));
      }

      const convertedMin = priceMin !== null ? convert(priceMin, sp.currency) : null;
      const convertedMax = priceMax !== null ? convert(priceMax, sp.currency) : null;

      // Margin
      let marginPct: number | null = null;
      if (costConverted && costConverted > 0 && convertedMin !== null && convertedMax !== null) {
        const avgConverted = (convertedMin + convertedMax) / 2;
        marginPct = round2((avgConverted - costConverted) / costConverted * 100);
      }

      return {
        store_product_id: sp.id,
        store_id: sp.store_id,
        store_name: store?.name || 'Unknown',
        platform_code: platform?.code || '',
        platform_name: platform?.name || '',
        platform_icon: platform?.icon || '🌐',
        status: sp.status,
        sync_error: sp.sync_error,
        currency: sp.currency,
        price_min: priceMin,
        price_max: priceMax,
        converted_min: convertedMin,
        converted_max: convertedMax,
        margin_pct: marginPct,
        last_sync_at: sp.last_sync_at,
        variants: spvList.map(v => ({
          id: v.id,
          shop_sku: v.shop_sku,
          sku: variantSkuMap.get(v.product_variant_id) || null,
          sale_price: v.sale_price,
          converted_price: v.sale_price && Number(v.sale_price) > 0
            ? convert(Number(v.sale_price), sp.currency)
            : null,
          status: v.status,
        })),
      };
    }).sort((a, b) => {
      if (a.platform_code !== b.platform_code) return a.platform_code.localeCompare(b.platform_code);
      return a.store_name.localeCompare(b.store_name);
    });

    return ok({
      product: {
        id: product.id,
        sku: product.sku,
        name: product.name,
        images: product.images,
        cost_price: product.cost_price,
        cost_currency: product.cost_currency,
        cost_converted: costConverted,
      },
      channels,
      meta: { base_currency: baseCurrency },
    });
  } catch (error) {
    console.error('[product-channels] error:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return fail(`获取渠道明细失败: ${msg}`);
  }
}
