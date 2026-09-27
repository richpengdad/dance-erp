import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, getUserStoreIds } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// Internal data types
interface StoreProductRow {
  id: string;
  store_id: string;
  product_id: string;
  price: string | null;
  currency: string;
  status: string;
  sync_error: string | null;
  last_sync_at: string | null;
}

interface VariantRow {
  store_product_id: string;
  sale_price: string | null;
  status: string;
}

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  images: unknown;
  cost_price: string | null;
  cost_currency: string;
}

interface StoreRow {
  id: string;
  name: string;
  platform_id: string;
  currency: string;
}

interface PlatformRow {
  id: string;
  code: string;
  name: string;
  icon: string;
}

// Channel overview item type
interface ChannelItem {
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
  variant_count: number;
  last_sync_at: string | null;
}

interface OverviewItem {
  id: string;
  sku: string;
  name: string;
  image: string | null;
  cost_price: string | null;
  cost_currency: string;
  coverage: {
    mapped_stores: number;
    listed_stores: number;
    platforms: number;
    error_stores: number;
  };
  margin_range: { min: number; max: number; estimated: boolean } | null;
  price_spread_pct: number | null;
  channels: ChannelItem[];
}

// Fetch real-time rates from frankfurter.app (free, no API key)
// Returns a map: "FROM->BASE" => rate
// Optimization: single API call from base currency to all needed currencies, then compute inverse
async function fetchRates(baseCurrency: string, neededCurrencies: string[]): Promise<Map<string, number>> {
  const rateMap = new Map<string, number>();
  // currencies we need to convert FROM (exclude base itself)
  const fromCurrencies = [...new Set(neededCurrencies.filter(c => c !== baseCurrency))];
  if (fromCurrencies.length === 0) return rateMap;

  try {
    // Single call: base -> all needed currencies
    const res = await fetch(
      `https://api.frankfurter.app/latest?from=${baseCurrency}&to=${fromCurrencies.join(',')}`,
      { signal: AbortSignal.timeout(8000), redirect: 'follow' }
    );
    if (res.ok) {
      const data = await res.json() as { rates: Record<string, number> };
      // frankfurter returns { rates: { USD: 0.14, EUR: 0.13, ... } } for from=CNY
      // We need FROM->BASE = 1 / (BASE->FROM)
      for (const [cur, baseToCur] of Object.entries(data.rates || {})) {
        if (baseToCur > 0) {
          rateMap.set(`${cur}->${baseCurrency}`, 1 / baseToCur);
        }
      }
    }
  } catch {
    // Rate fetch failed, conversions will show as null
  }
  return rateMap;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const userStoreIds = await getUserStoreIds(request);
    const url = new URL(request.url);
    const search = url.searchParams;
    const baseCurrency = search.get('base_currency') || 'CNY';
    const platformId = search.get('platform_id') || '';
    const storeId = search.get('store_id') || '';
    const status = search.get('status') || '';
    const brandId = search.get('brand_id') || '';
    const companyId = search.get('company_id') || '';
    const searchKey = search.get('search') || '';
    const page = parseInt(search.get('page') || '1', 10);
    const pageSize = parseInt(search.get('pageSize') || '12', 10);

    const supabase = getSupabaseClient();

    // 1. Query products with filters
    let query = supabase
      .from('products')
      .select('id, sku, name, name_en, images, cost_price, cost_currency, status, brand_id, company_id, category')
      .order('updated_at', { ascending: false });

    if (companyId) query = query.eq('company_id', companyId);
    if (brandId) query = query.eq('brand_id', brandId);
    if (searchKey) query = query.or(`sku.ilike.%${searchKey}%,name.ilike.%${searchKey}%`);

    // Get total count
    const countQuery = supabase
      .from('products')
      .select('*', { count: 'exact', head: true });
    if (companyId) countQuery.eq('company_id', companyId);
    if (brandId) countQuery.eq('brand_id', brandId);
    if (searchKey) countQuery.or(`sku.ilike.%${searchKey}%,name.ilike.%${searchKey}%`);

    const { count: total } = await countQuery;
    const totalCount = total || 0;

    // Paginate products
    const offset = (page - 1) * pageSize;
    const { data: products, error: productErr } = await query.range(offset, offset + pageSize - 1);
    if (productErr) throw new Error(`products: ${productErr.message}`);

    if (!products || products.length === 0) {
      return ok({ list: [], total: totalCount, page, pageSize, meta: { base_currency: baseCurrency, missing_rates: [] } });
    }

    const productIds = (products as ProductRow[]).map((p) => p.id);

    // 2. Batch query store_products
    let spQuery = supabase
      .from('store_products')
      .select('id, store_id, product_id, price, currency, status, sync_error, last_sync_at')
      .in('product_id', productIds);

    // Apply store filter (platform filter needs store info first, so apply later)
    if (storeId) {
      spQuery = spQuery.eq('store_id', storeId);
    }
    if (status) {
      spQuery = spQuery.eq('status', status);
    }

    const { data: storeProducts, error: spErr } = await spQuery;
    if (spErr) throw new Error(`store_products: ${spErr.message}`);

    // Filter by user store permission
    let filteredSPs: StoreProductRow[] = (storeProducts as StoreProductRow[]) || [];
    if (userStoreIds) {
      filteredSPs = filteredSPs.filter((sp) => userStoreIds.includes(sp.store_id));
    }

    // 3. Batch query shop_product_variants
    const spIds = filteredSPs.map((sp) => sp.id);
    let variants: VariantRow[] = [];
    if (spIds.length > 0) {
      const { data: spvs } = await supabase
        .from('shop_product_variants')
        .select('store_product_id, sale_price, status')
        .in('store_product_id', spIds);
      variants = (spvs as VariantRow[]) || [];
    }

    // 4. Batch query stores and platforms
    const storeIds = [...new Set(filteredSPs.map((sp) => sp.store_id))];
    let storesMap = new Map<string, StoreRow>();
    let platformsMap = new Map<string, PlatformRow>();

    if (storeIds.length > 0) {
      const { data: stores } = await supabase
        .from('stores')
        .select('id, name, platform_id, currency')
        .in('id', storeIds);
      ((stores as StoreRow[]) || []).forEach((s) => {
        storesMap.set(s.id, s);
      });

      const platformIds = [...new Set([...storesMap.values()].map(s => s.platform_id))];
      if (platformIds.length > 0) {
        const { data: platforms } = await supabase
          .from('platforms')
          .select('id, code, name, icon')
          .in('id', platformIds);
        ((platforms as PlatformRow[]) || []).forEach((p) => {
          platformsMap.set(p.id, p);
        });
      }
    }

    // 5. Apply platform filter (need store->platform mapping)
    if (platformId) {
      const matchingStoreIds = [...storesMap.entries()]
        .filter(([_, v]) => v.platform_id === platformId)
        .map(([k]) => k);
      filteredSPs = filteredSPs.filter((sp) => matchingStoreIds.includes(sp.store_id));
    }

    // 6. Collect needed currencies for rate conversion
    const neededCurrencies = new Set<string>();
    neededCurrencies.add(baseCurrency);
    filteredSPs.forEach((sp) => neededCurrencies.add(sp.currency));
    (products as ProductRow[]).forEach((p) => {
      if (p.cost_currency) neededCurrencies.add(p.cost_currency);
    });

    // Fetch real-time rates
    const rateMap = await fetchRates(baseCurrency, [...neededCurrencies]);

    function convert(amount: number, from: string): number | null {
      if (from === baseCurrency) return round2(amount);
      const rate = rateMap.get(`${from}->${baseCurrency}`);
      if (!rate) return null;
      return round2(amount * rate);
    }

    // 7. Aggregate per product
    const spsByProduct = new Map<string, StoreProductRow[]>();
    filteredSPs.forEach((sp) => {
      const arr = spsByProduct.get(sp.product_id) || [];
      arr.push(sp);
      spsByProduct.set(sp.product_id, arr);
    });

    const variantsBySP = new Map<string, VariantRow[]>();
    variants.forEach((v) => {
      const arr = variantsBySP.get(v.store_product_id) || [];
      arr.push(v);
      variantsBySP.set(v.store_product_id, arr);
    });

    const list: OverviewItem[] = (products as ProductRow[]).map((p) => {
      const sps = spsByProduct.get(p.id) || [];

      // Build channels
      const channels: ChannelItem[] = sps.map((sp) => {
        const store = storesMap.get(sp.store_id);
        const platform = store ? platformsMap.get(store.platform_id) : null;
        const spvList = variantsBySP.get(sp.id) || [];

        // Price range from variants
        const prices = spvList
          .filter((v) =>
            (v.status === 'active' || v.status === 'pending' || v.status === 'listed') && Number(v.sale_price) > 0
          )
          .map((v) => Number(v.sale_price));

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
          variant_count: spvList.length,
          last_sync_at: sp.last_sync_at,
        };
      });

      // Coverage stats
      const mappedStores = sps.length;
      const listedStores = sps.filter((s) => s.status === 'listed').length;
      const platformSet = new Set<string>();
      sps.forEach((sp) => {
        const st = storesMap.get(sp.store_id);
        if (st) platformSet.add(st.platform_id);
      });
      const errorStores = sps.filter((s) => s.status === 'error' || s.sync_error).length;

      // Margin range
      let marginRange: { min: number; max: number; estimated: boolean } | null = null;
      if (p.cost_price && Number(p.cost_price) > 0) {
        const costConverted = convert(Number(p.cost_price), p.cost_currency);
        if (costConverted && costConverted > 0) {
          const allConverted: number[] = [];
          channels.forEach(ch => {
            if (ch.converted_min !== null) allConverted.push(ch.converted_min);
            if (ch.converted_max !== null) allConverted.push(ch.converted_max);
          });
          if (allConverted.length > 0) {
            const minMargin = round2((Math.min(...allConverted) - costConverted) / costConverted * 100);
            const maxMargin = round2((Math.max(...allConverted) - costConverted) / costConverted * 100);
            marginRange = { min: minMargin, max: maxMargin, estimated: true };
          }
        }
      }

      // Price spread
      let priceSpreadPct: number | null = null;
      const allConvertedForSpread = channels
        .map(ch => [ch.converted_min, ch.converted_max])
        .flat()
        .filter((v): v is number => v !== null);
      if (allConvertedForSpread.length >= 2) {
        const minVal = Math.min(...allConvertedForSpread);
        const maxVal = Math.max(...allConvertedForSpread);
        if (minVal > 0) {
          priceSpreadPct = round2((maxVal - minVal) / minVal * 100);
        }
      }

      // Get first image
      let image: string | null = null;
      if (p.images) {
        const imgs = p.images;
        if (Array.isArray(imgs) && imgs.length > 0 && typeof imgs[0] === 'string') {
          image = imgs[0] as string;
        }
      }

      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        image,
        cost_price: p.cost_price,
        cost_currency: p.cost_currency,
        coverage: {
          mapped_stores: mappedStores,
          listed_stores: listedStores,
          platforms: platformSet.size,
          error_stores: errorStores,
        },
        margin_range: marginRange,
        price_spread_pct: priceSpreadPct,
        channels: channels.sort((a, b) => {
          // Sort by platform then store name
          if (a.platform_code !== b.platform_code) return a.platform_code.localeCompare(b.platform_code);
          return a.store_name.localeCompare(b.store_name);
        }),
      };
    });

    // Filter out products with no channels if a store/platform/status filter was applied
    const filteredList = (platformId || storeId || status)
      ? list.filter(item => item.channels.length > 0)
      : list;

    // Recalculate total if filtered
    const finalTotal = (platformId || storeId || status) ? filteredList.length : totalCount;

    return ok({
      list: filteredList,
      total: finalTotal,
      page,
      pageSize,
      meta: { base_currency: baseCurrency, missing_rates: [] },
    });
  } catch (error) {
    console.error('[channel-overview] error:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return fail(`获取渠道总览失败: ${msg}`);
  }
}
