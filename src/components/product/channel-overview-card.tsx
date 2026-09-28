'use client';

import { Package, ExternalLink, AlertTriangle, ChevronRight } from 'lucide-react';
import { PriceSpreadBadge } from '@/components/product/price-spread-badge';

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

interface ChannelOverviewCardProps {
  item: OverviewItem;
  baseCurrency: string;
  highlighted?: boolean;
  onOpenDetail: (item: OverviewItem) => void;
}

const currencySymbols: Record<string, string> = {
  CNY: '¥', USD: '$', EUR: '€', GBP: '£', JPY: '¥', MYR: 'RM', SGD: 'S$', HKD: 'HK$',
};

function getSymbol(currency: string): string {
  return currencySymbols[currency] || currency + ' ';
}

function formatPrice(min: number | null, max: number | null, currency: string): string {
  if (min === null && max === null) return '—';
  const sym = getSymbol(currency);
  if (min === max) return `${sym}${min?.toFixed(2)}`;
  return `${sym}${min?.toFixed(2)}~${max?.toFixed(2)}`;
}

function formatConverted(min: number | null, max: number | null, base: string): string {
  if (min === null && max === null) return '—';
  const sym = getSymbol(base);
  if (min === max) return `≈${sym}${min?.toFixed(0)}`;
  return `≈${sym}${min?.toFixed(0)}~${max?.toFixed(0)}`;
}

const statusConfig: Record<string, { label: string; color: string }> = {
  listed: { label: '已上架', color: 'text-green-600' },
  pending: { label: '待上架', color: 'text-gray-400' },
  unlisted: { label: '已下架', color: 'text-gray-400' },
  error: { label: '异常', color: 'text-red-500' },
  active: { label: '已上架', color: 'text-green-600' },
};

export function ChannelOverviewCard({ item, baseCurrency, highlighted, onOpenDetail }: ChannelOverviewCardProps) {
  const visibleChannels = item.channels.slice(0, 4);
  const hiddenCount = item.channels.length - visibleChannels.length;
  const costSym = getSymbol(item.cost_currency);

  return (
    <div
      className={`rounded-xl border bg-white p-4 shadow-sm transition-all hover:shadow-md ${
        highlighted ? 'border-primary ring-2 ring-primary/20' : 'border-border'
      }`}
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 overflow-hidden">
          {item.image ? (
            <img src={item.image} alt={item.name} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <Package className="h-6 w-6 text-gray-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold text-gray-900 truncate">{item.sku}</span>
            {item.price_spread_pct !== null && item.price_spread_pct > 20 && (
              <PriceSpreadBadge spreadPct={item.price_spread_pct} />
            )}
          </div>
          <p className="text-xs text-gray-500 truncate">{item.name}</p>
        </div>
      </div>

      {/* Stats line */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {item.cost_price && Number(item.cost_price) > 0 && (
          <span className="text-gray-500">成本 {costSym}{Number(item.cost_price).toFixed(0)}</span>
        )}
        <span className="text-gray-500">
          铺货 <span className="font-medium text-gray-700">{item.coverage.listed_stores}/{item.coverage.mapped_stores}</span> 店
        </span>
        <span className="text-gray-500">
          覆盖 <span className="font-medium text-gray-700">{item.coverage.platforms}</span> 平台
        </span>
        {item.margin_range && (
          <span className="text-gray-500" title="估算 · 仅扣采购成本，未含平台佣金、物流、广告等费用">
            毛利 <span className="font-medium text-primary">{item.margin_range.min}%~{item.margin_range.max}%</span> 估算
          </span>
        )}
        {item.coverage.error_stores > 0 && (
          <span className="inline-flex items-center gap-0.5 text-red-500">
            <AlertTriangle className="h-3 w-3" />
            {item.coverage.error_stores}异常
          </span>
        )}
      </div>

      {/* Channels */}
      <div className="mt-3 space-y-1.5 border-t border-border pt-3">
        {item.channels.length === 0 ? (
          <p className="text-xs text-gray-400 py-2">暂无渠道映射</p>
        ) : (
          visibleChannels.map((ch) => {
            const sc = statusConfig[ch.status] || statusConfig.pending;
            return (
              <div key={ch.store_product_id} className="flex items-center gap-2 text-xs">
                <span className="text-sm">{ch.platform_icon || '🌐'}</span>
                <span className="w-24 shrink-0 truncate text-gray-600">{ch.store_name}</span>
                <span className="flex-1 truncate font-mono text-gray-700">
                  {formatPrice(ch.price_min, ch.price_max, ch.currency)}
                </span>
                <span className="shrink-0 text-gray-400">
                  {formatConverted(ch.converted_min, ch.converted_max, baseCurrency)}
                </span>
                <span className={`shrink-0 h-1.5 w-1.5 rounded-full ${
                  ch.status === 'listed' || ch.status === 'active' ? 'bg-green-500' :
                  ch.status === 'error' ? 'bg-red-500' : 'bg-gray-300'
                }`} title={sc.label + (ch.sync_error ? `: ${ch.sync_error}` : '')} />
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      {item.channels.length > 0 && (
        <div className="mt-2 flex items-center justify-end border-t border-border pt-2">
          <button
            onClick={() => onOpenDetail(item)}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {hiddenCount > 0 ? `展开全部 ${item.channels.length} 个渠道` : '展开明细'}
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}
