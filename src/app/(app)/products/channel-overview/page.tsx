'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, LayoutGrid, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiCall, getUserIdFromStorage } from '@/hooks/use-api';
import { ChannelOverviewCard } from '@/components/product/channel-overview-card';
import { ChannelDetailDrawer } from '@/components/product/channel-detail-drawer';
import type { ApiResponse } from '@/lib/types';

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

interface ChannelVariant {
  id: string;
  shop_sku: string | null;
  sku: string | null;
  sale_price: string | null;
  converted_price: number | null;
  status: string;
}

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
  variants: ChannelVariant[];
}

interface ProductDetail {
  id: string;
  sku: string;
  name: string;
  images: unknown;
  cost_price: string | null;
  cost_currency: string;
  cost_converted: number | null;
}

interface Platform {
  id: string;
  code: string;
  name: string;
  icon: string;
}

interface Store {
  id: string;
  name: string;
  platform_id: string;
}

export default function ChannelOverviewPage() {
  const [list, setList] = useState<OverviewItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);

  // Filters
  const [baseCurrency, setBaseCurrency] = useState('CNY');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [platformId, setPlatformId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [status, setStatus] = useState('');
  const [brandId, setBrandId] = useState('');

  // Options
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);

  // Detail drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<ProductDetail | null>(null);
  const [detailChannels, setDetailChannels] = useState<ChannelDetail[]>([]);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const uid = typeof window !== 'undefined' ? getUserIdFromStorage() : null;
  const headers: Record<string, string> = uid ? { 'x-user-id': uid } : {};

  // Load options
  useEffect(() => {
    (async () => {
      try {
        const res = await apiCall<{ companies: unknown; brands: { id: string; name: string }[]; platforms: Platform[]; currencies: unknown; stores: Store[] }>('/api/options', 'GET');
        if (res.success && res.data) {
          setPlatforms(res.data.platforms || []);
          setBrands(res.data.brands || []);
          setStores(res.data.stores || []);
        }
      } catch { /* ignore */ }
    })();
  }, []);

  // Check for ?product_id= to highlight
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const pid = params.get('product_id');
      if (pid) setHighlightedId(pid);
    }
  }, []);

  // Fetch overview data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      query.set('page', String(page));
      query.set('pageSize', String(pageSize));
      query.set('base_currency', baseCurrency);
      if (search) query.set('search', search);
      if (platformId) query.set('platform_id', platformId);
      if (storeId) query.set('store_id', storeId);
      if (status) query.set('status', status);
      if (brandId) query.set('brand_id', brandId);

      const res = await fetch(`/api/products/channel-overview?${query.toString()}`, { headers, credentials: 'same-origin' });
      const json: ApiResponse<{ list: OverviewItem[]; total: number; page: number; pageSize: number }> = await res.json();
      if (json.success && json.data) {
        setList(json.data.list);
        setTotal(json.data.total);
      } else {
        setError(json.error || '请求失败');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, baseCurrency, search, platformId, storeId, status, brandId, uid]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Fetch channel detail
  const handleOpenDetail = useCallback(async (item: OverviewItem) => {
    setDrawerOpen(true);
    setDetailProduct({
      id: item.id,
      sku: item.sku,
      name: item.name,
      images: null,
      cost_price: item.cost_price,
      cost_currency: item.cost_currency,
      cost_converted: null,
    });
    setDetailChannels([]);

    try {
      const query = new URLSearchParams();
      query.set('base_currency', baseCurrency);
      const res = await fetch(`/api/products/${item.id}/channels?${query.toString()}`, { headers, credentials: 'same-origin' });
      const json: ApiResponse<{
        product: ProductDetail;
        channels: ChannelDetail[];
      }> = await res.json();
      if (json.success && json.data) {
        setDetailProduct(json.data.product);
        setDetailChannels(json.data.channels);
      }
    } catch { /* ignore */ }
  }, [baseCurrency, uid]);

  const handleSearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-4 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold">渠道总览</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">基准币种</span>
          <select
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
          >
            <option value="CNY">人民币 (CNY)</option>
            <option value="USD">美元 (USD)</option>
            <option value="EUR">欧元 (EUR)</option>
          </select>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="搜索 SKU / 品名..."
            className="h-9 w-56 rounded-lg border border-input bg-background pl-8 pr-3 text-sm"
          />
        </div>
        <select
          value={platformId}
          onChange={(e) => { setPage(1); setPlatformId(e.target.value); }}
          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
        >
          <option value="">全部平台</option>
          {platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select
          value={storeId}
          onChange={(e) => { setPage(1); setStoreId(e.target.value); }}
          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
        >
          <option value="">全部店铺</option>
          {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select
          value={status}
          onChange={(e) => { setPage(1); setStatus(e.target.value); }}
          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
        >
          <option value="">全部状态</option>
          <option value="listed">已上架</option>
          <option value="pending">待上架</option>
          <option value="unlisted">已下架</option>
          <option value="error">异常</option>
        </select>
        <select
          value={brandId}
          onChange={(e) => { setPage(1); setBrandId(e.target.value); }}
          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
        >
          <option value="">全部品牌</option>
          {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <p className="text-sm">加载中...</p>
        </div>
      ) : error ? (
        <div className="flex items-center justify-center py-20 text-red-500">
          <p className="text-sm">{error}</p>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <LayoutGrid className="h-10 w-10 mb-2" />
          <p className="text-sm">暂无渠道数据</p>
        </div>
      ) : (
        <>
          {/* Card grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map(item => (
              <ChannelOverviewCard
                key={item.id}
                item={item}
                baseCurrency={baseCurrency}
                highlighted={highlightedId === item.id}
                onOpenDetail={handleOpenDetail}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center rounded-lg border border-border px-2 py-1 text-sm disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm text-gray-600">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center rounded-lg border border-border px-2 py-1 text-sm disabled:opacity-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Detail Drawer */}
      <ChannelDetailDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        product={detailProduct}
        channels={detailChannels}
        baseCurrency={baseCurrency}
      />
    </div>
  );
}
