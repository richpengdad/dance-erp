'use client';

import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ChevronDown, ChevronRight, ExternalLink, Package } from 'lucide-react';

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

interface ChannelDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductDetail | null;
  channels: ChannelDetail[];
  baseCurrency: string;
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
  return `${sym}${min?.toFixed(2)} ~ ${sym}${max?.toFixed(2)}`;
}

const statusConfig: Record<string, { label: string; color: string }> = {
  listed: { label: '已上架', color: 'text-green-600' },
  pending: { label: '待上架', color: 'text-gray-400' },
  unlisted: { label: '已下架', color: 'text-gray-400' },
  error: { label: '异常', color: 'text-red-500' },
  active: { label: '已上架', color: 'text-green-600' },
};

export function ChannelDetailDrawer({ open, onOpenChange, product, channels, baseCurrency }: ChannelDetailDrawerProps) {
  const [expandedStore, setExpandedStore] = useState<string | null>(null);

  if (!product) return null;

  const costSym = getSymbol(product.cost_currency);
  const baseSym = getSymbol(baseCurrency);

  // Group by platform
  const platformGroups = new Map<string, ChannelDetail[]>();
  channels.forEach(ch => {
    const key = ch.platform_code || 'other';
    const arr = platformGroups.get(key) || [];
    arr.push(ch);
    platformGroups.set(key, arr);
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[720px] max-w-full overflow-y-auto sm:max-w-[720px]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <span className="font-mono text-base">{product.sku}</span>
            <span className="text-sm font-normal text-gray-500">· {product.name}</span>
          </SheetTitle>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
            {product.cost_price && Number(product.cost_price) > 0 && (
              <span>成本 {costSym}{Number(product.cost_price).toFixed(2)}({product.cost_currency})</span>
            )}
            <span>铺货 <span className="font-medium text-gray-700">{channels.filter(c => c.status === 'listed' || c.status === 'active').length}/{channels.length}</span></span>
            <span>覆盖 <span className="font-medium text-gray-700">{platformGroups.size}</span> 平台</span>
          </div>
        </SheetHeader>

        <div className="mt-4">
          {/* Table header */}
          <div className="grid grid-cols-[1fr_70px_1fr_90px_80px_50px] gap-2 border-b border-border pb-2 text-xs font-medium text-gray-500">
            <span>店铺</span>
            <span>状态</span>
            <span>价格区间(原币)</span>
            <span>折算({baseCurrency})</span>
            <span>估算毛利率</span>
            <span></span>
          </div>

          {/* Channel rows */}
          <div className="divide-y divide-border">
            {channels.map(ch => {
              const sc = statusConfig[ch.status] || statusConfig.pending;
              const isExpanded = expandedStore === ch.store_product_id;
              const hasVariants = ch.variants.length > 0;

              return (
                <div key={ch.store_product_id}>
                  <div
                    className="grid grid-cols-[1fr_70px_1fr_90px_80px_50px] cursor-pointer items-center gap-2 py-2 text-xs hover:bg-gray-50"
                    onClick={() => hasVariants && setExpandedStore(isExpanded ? null : ch.store_product_id)}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {hasVariants && (
                        isExpanded ? <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" /> : <ChevronRight className="h-3 w-3 shrink-0 text-gray-400" />
                      )}
                      <span className="text-sm">{ch.platform_icon || '🌐'}</span>
                      <span className="truncate text-gray-700">{ch.store_name}</span>
                    </div>
                    <span className={sc.color}>●{sc.label}</span>
                    <span className="font-mono text-gray-700">
                      {formatPrice(ch.price_min, ch.price_max, ch.currency)}
                    </span>
                    <span className="text-gray-500">
                      {ch.converted_min !== null
                        ? `${baseSym}${ch.converted_min.toFixed(0)}${ch.converted_max !== null && ch.converted_max !== ch.converted_min ? `~${baseSym}${ch.converted_max.toFixed(0)}` : ''}`
                        : '—'}
                    </span>
                    <span className="text-primary">
                      {ch.margin_pct !== null ? `${ch.margin_pct}%` : '—'}
                    </span>
                    <a
                      href={`/products/store-products?store_id=${ch.store_id}&search=${product.sku}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  {/* Expanded variants */}
                  {isExpanded && hasVariants && (
                    <div className="ml-6 mb-2 border-l border-border pl-3">
                      <div className="grid grid-cols-[1fr_1fr_80px_80px] gap-2 py-1 text-xs text-gray-400">
                        <span>店铺SKU</span>
                        <span>中台SKU</span>
                        <span>售价</span>
                        <span>折算</span>
                      </div>
                      {ch.variants.map(v => (
                        <div key={v.id} className="grid grid-cols-[1fr_1fr_80px_80px] gap-2 py-1 text-xs text-gray-600">
                          <span className="font-mono truncate">{v.shop_sku || '—'}</span>
                          <span className="font-mono truncate">{v.sku || '—'}</span>
                          <span className="font-mono">{v.sale_price ? `${getSymbol(ch.currency)}${Number(v.sale_price).toFixed(2)}` : '—'}</span>
                          <span className="font-mono text-gray-500">
                            {v.converted_price !== null ? `${baseSym}${v.converted_price.toFixed(0)}` : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {channels.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <Package className="h-10 w-10 mb-2" />
              <p className="text-sm">暂无渠道映射</p>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
