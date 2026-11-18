'use client';

import { useState } from 'react';
import { useApiList, apiCall } from '@/hooks/use-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Store,
  Package,
  Tags,
  DollarSign,
  ChevronRight,
} from 'lucide-react';

interface BrandSpu {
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
}

interface BrandItem {
  brand_id: string;
  brand_name: string;
  brand_name_en: string | null;
  store_count: number;
  spu_count: number;
  total_sku_count: number;
  price_min: number | null;
  price_max: number | null;
  spus: BrandSpu[];
}

interface BrandDetail {
  brand_id: string;
  brand_name: string;
  brand_name_en: string | null;
  store_count: number;
  spu_count: number;
  spus: Array<{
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
  }>;
}

function priceRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return '-';
  if (min === max) return `${min?.toFixed(2)}`;
  return `${min?.toFixed(2)} ~ ${max?.toFixed(2)}`;
}

export default function BrandInventoryPage() {
  const { data, loading, total, page, setPage } = useApiList<BrandItem>('/api/brand-inventory');
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<BrandDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const handleOpenDetail = async (brandId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await apiCall<BrandDetail>(`/api/brand-inventory/${brandId}`);
      setDetail(res.data || null);
    } catch (err) {
      console.error('Failed to load brand detail:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">品牌货盘</h1>
          <p className="text-sm text-muted-foreground mt-1">
            查看每个品牌在售的款式(SPU)和规格(SKU)分布，以及各店铺售价情况
          </p>
        </div>
        <Badge variant="secondary">{total} 个品牌</Badge>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Package className="h-12 w-12 mb-3 opacity-30" />
            <p>暂无品牌货盘数据</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.map((brand) => (
            <Card
              key={brand.brand_id}
              className="cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
              onClick={() => handleOpenDetail(brand.brand_id)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-lg truncate">{brand.brand_name}</CardTitle>
                    {brand.brand_name_en && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {brand.brand_name_en}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/50 py-2">
                    <Store className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                    <div className="text-lg font-semibold">{brand.store_count}</div>
                    <div className="text-xs text-muted-foreground">店铺</div>
                  </div>
                  <div className="rounded-lg bg-muted/50 py-2">
                    <Package className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                    <div className="text-lg font-semibold">{brand.spu_count}</div>
                    <div className="text-xs text-muted-foreground">款式</div>
                  </div>
                  <div className="rounded-lg bg-muted/50 py-2">
                    <Tags className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                    <div className="text-lg font-semibold">{brand.total_sku_count}</div>
                    <div className="text-xs text-muted-foreground">规格</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t">
                  <div className="flex items-center gap-1.5 text-sm">
                    <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">售价区间</span>
                  </div>
                  <span className="text-sm font-medium">
                    {priceRange(brand.price_min, brand.price_max)}
                  </span>
                </div>
                {/* Top SPU preview */}
                {brand.spus.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t">
                    <p className="text-xs text-muted-foreground">在售款式预览</p>
                    <div className="flex flex-wrap gap-1">
                      {brand.spus.slice(0, 4).map((spu) => (
                        <Badge key={spu.product_id} variant="outline" className="text-xs">
                          {spu.name.length > 10 ? spu.name.slice(0, 10) + '...' : spu.name}
                        </Badge>
                      ))}
                      {brand.spus.length > 4 && (
                        <Badge variant="outline" className="text-xs text-muted-foreground">
                          +{brand.spus.length - 4}
                        </Badge>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div className="flex justify-center pt-4">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </Button>
            <span className="text-sm text-muted-foreground">
              {page} / {Math.ceil(total / 20)}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= Math.ceil(total / 20)}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </Button>
          </div>
        </div>
      )}

      {/* Detail Sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-2xl overflow-y-auto p-0"
        >
          <SheetHeader className="px-6 py-4 border-b sticky top-0 bg-background z-10">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-xl">
                {detail?.brand_name || '品牌详情'}
              </SheetTitle>
            </div>
          </SheetHeader>

          {detailLoading ? (
            <div className="p-6 space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : detail ? (
            <div className="p-6 space-y-4">
              {/* Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-muted/50 p-3 text-center">
                  <Store className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                  <div className="text-xl font-semibold">{detail.store_count}</div>
                  <div className="text-xs text-muted-foreground">店铺数</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-3 text-center">
                  <Package className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                  <div className="text-xl font-semibold">{detail.spu_count}</div>
                  <div className="text-xs text-muted-foreground">款式数</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-3 text-center">
                  <Tags className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                  <div className="text-xl font-semibold">
                    {detail.spus.reduce((sum, s) => sum + s.skus.length, 0)}
                  </div>
                  <div className="text-xs text-muted-foreground">规格数</div>
                </div>
              </div>

              {/* SPU List */}
              {detail.spus.map((spu) => (
                <Card key={spu.product_id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start gap-3">
                      {spu.image_url ? (
                        <img
                          src={spu.image_url}
                          alt={spu.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
                          <Package className="h-5 w-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium truncate">{spu.name}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">SPU: {spu.spu}</Badge>
                          <Badge variant="outline" className="text-xs">{spu.skus.length} 个规格</Badge>
                          <Badge variant="outline" className="text-xs">{spu.store_count} 店铺</Badge>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs text-muted-foreground">售价区间</div>
                        <div className="text-sm font-medium">
                          {priceRange(spu.price_min, spu.price_max)}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {/* Store tags */}
                    <div className="flex flex-wrap gap-1 mb-3">
                      {spu.store_names.map((name) => (
                        <Badge key={name} variant="secondary" className="text-xs">
                          <Store className="h-3 w-3 mr-1" />
                          {name}
                        </Badge>
                      ))}
                      {spu.platforms.map((p) => (
                        <Badge key={p} variant="outline" className="text-xs">{p}</Badge>
                      ))}
                    </div>

                    {/* SKU Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b text-muted-foreground">
                            <th className="text-left py-2 pr-3 font-medium">SKU</th>
                            <th className="text-left py-2 pr-3 font-medium">规格</th>
                            <th className="text-left py-2 pr-3 font-medium">店铺</th>
                            <th className="text-left py-2 pr-3 font-medium">平台</th>
                            <th className="text-left py-2 pr-3 font-medium">店铺SKU</th>
                            <th className="text-right py-2 font-medium">售价</th>
                          </tr>
                        </thead>
                        <tbody>
                          {spu.skus.map((sku) =>
                            sku.stores.length > 0 ? (
                              sku.stores.map((st, idx) => (
                                <tr key={`${sku.sku}-${idx}`} className="border-b last:border-0">
                                  {idx === 0 && (
                                    <td
                                      className="py-2 pr-3 align-top font-mono text-xs"
                                      rowSpan={sku.stores.length}
                                    >
                                      {sku.sku}
                                    </td>
                                  )}
                                  {idx === 0 && (
                                    <td
                                      className="py-2 pr-3 align-top text-xs"
                                      rowSpan={sku.stores.length}
                                    >
                                      {sku.properties_value || '-'}
                                    </td>
                                  )}
                                  <td className="py-2 pr-3 text-xs">{st.store_name}</td>
                                  <td className="py-2 pr-3 text-xs">{st.platform}</td>
                                  <td className="py-2 pr-3 font-mono text-xs">{st.shop_sku || '-'}</td>
                                  <td className="py-2 text-right text-xs">
                                    {st.price !== null ? st.price.toFixed(2) : '-'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr key={sku.sku} className="border-b last:border-0">
                                <td className="py-2 pr-3 font-mono text-xs">{sku.sku}</td>
                                <td className="py-2 pr-3 text-xs">{sku.properties_value || '-'}</td>
                                <td className="py-2 pr-3 text-xs text-muted-foreground" colSpan={4}>
                                  暂无店铺售价
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
