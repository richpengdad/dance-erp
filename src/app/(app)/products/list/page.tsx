'use client';

import { useState, useEffect } from 'react';
import { Package, RefreshCw, Cloud, Store as StoreIcon, Eye, LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { Product, Company, Brand, Store, ProductVariant } from '@/lib/types';

const statusLabels: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'bg-gray-100 text-gray-500' },
  active: { text: '正常', color: 'bg-emerald-100 text-emerald-700' },
  inactive: { text: '下架', color: 'bg-amber-100 text-amber-700' },
  deleted: { text: '已删除', color: 'bg-red-100 text-red-700' },
};

// 相对时间格式化
function formatRelativeTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 30) return date.toLocaleDateString('zh-CN');
  if (days > 0) return `${days}天前`;
  if (hours > 0) return `${hours}小时前`;
  if (minutes > 0) return `${minutes}分钟前`;
  return '刚刚';
}

export default function ProductsListPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [storeFilter, setStoreFilter] = useState<string[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [variantOpen, setVariantOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [variantLoading, setVariantLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[]; stores: Store[] }>('/api/options', 'GET');
      if (res.success && res.data) {
        setCompanies(res.data.companies);
        setBrands(res.data.brands);
        setStores(res.data.stores || []);
      }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<Product>('/api/products', {
    search,
    companyId: companyFilter,
    brandId: brandFilter,
    status: statusFilter,
    storeIds: storeFilter.length > 0 ? storeFilter.join(',') : '',
  });

  const toggleStoreFilter = (storeId: string) => {
    setStoreFilter((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
    setPage(1);
  };

  const handleViewVariants = async (product: Product) => {
    setVariantProduct(product);
    setVariantOpen(true);
    setVariantLoading(true);
    const res = await apiCall<ProductVariant[]>(`/api/products/${product.id}/variants`, 'GET');
    setVariantLoading(false);
    if (res.success && res.data) {
      setVariants(res.data);
    } else {
      setVariants([]);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    const res = await apiCall('/api/products/sync', 'POST');
    setSyncing(false);
    if (res.success) {
      alert(res.message || '同步完成');
      setSyncOpen(false);
      refresh();
    } else {
      const errMsg = res.error || '同步失败';
      if (errMsg.includes('授权失败') || errMsg.includes('401')) {
        alert('中台授权失败，请检查系统设置中的中台 API 配置（client_id 和 client_secret）是否正确。');
      } else if (errMsg.includes('无法连接')) {
        alert('无法连接数据中台，请检查网络或中台服务是否可用。');
      } else {
        alert(errMsg);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">产品管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">数据来源：数据中台同步（只读模式）</p>
        </div>
        <Button variant="outline" onClick={() => setSyncOpen(true)}>
          <Cloud className="h-4 w-4 mr-1" />中台同步
        </Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索SPU、产品名称、规格SKU..."
        filters={
          <>
            <select value={companyFilter} onChange={(e) => { setCompanyFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部公司</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={brandFilter} onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部品牌</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部状态</option>
              <option value="active">正常</option>
              <option value="inactive">下架</option>
              <option value="deleted">已删除</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th className="w-16">图片</Th><Th>SPU</Th><Th>产品名称</Th><Th>分类</Th><Th>品牌</Th><Th>规格数</Th><Th>上架店铺数</Th><Th>最新上架</Th><Th>同步时间</Th><Th>状态</Th><Th>操作</Th></>}
      >
        {data.map((p) => (
          <tr key={p.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="w-16">
              {p.images && p.images.length > 0 ? (
                <img src={p.images[0]} alt={p.name} className="h-10 w-10 cursor-zoom-in rounded-md object-cover ring-1 ring-border transition hover:ring-primary" referrerPolicy="no-referrer" onClick={() => setPreviewImage(p.images![0])} />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
                  <Package className="h-4 w-4 text-muted-foreground" />
                </div>
              )}
            </Td>
            <Td className="font-mono text-xs">{p.sku}</Td>
            <Td className="font-medium"><Package className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{p.name}</Td>
            <Td className="text-sm">{p.category || '-'}</Td>
            <Td className="text-sm">{p.brand?.name || '-'}</Td>
            <Td className="text-sm font-mono">{p.variant_count ?? 0}</Td>
            <Td className="text-sm">
              {p.store_count && p.store_count > 0 ? (
                <span className="inline-flex items-center gap-1"><StoreIcon className="h-3 w-3 text-muted-foreground" />{p.store_count}</span>
              ) : '-'}
            </Td>
            <Td className="text-sm text-muted-foreground">{formatRelativeTime(p.last_listed_at)}</Td>
            <Td className="text-sm text-muted-foreground"><span title={p.sync_at || ''}>{formatRelativeTime(p.sync_at)}</span></Td>
            <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[p.status]?.color}`}>{statusLabels[p.status]?.text}</span></Td>
            <Td>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleViewVariants(p)}>
                <Eye className="h-3.5 w-3.5 mr-1" />规格
              </Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-primary" onClick={() => window.open(`/products/channel-overview?product_id=${p.id}`, '_self')}>
                <LayoutGrid className="h-3.5 w-3.5 mr-1" />渠道
              </Button>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Store filter bar */}
      {storeFilter.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">已选店铺:</span>
          {storeFilter.map((sid) => {
            const store = stores.find((s) => s.id === sid);
            return (
              <span key={sid} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs">
                {store?.name || sid}
                <button onClick={() => toggleStoreFilter(sid)} className="text-muted-foreground hover:text-foreground">&times;</button>
              </span>
            );
          })}
        </div>
      )}

      {/* Sync Dialog */}
      <Dialog open={syncOpen} onOpenChange={setSyncOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>中台产品同步</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              点击「开始同步」将从数据中台拉取全部产品数据。系统会自动更新已存在的产品信息、新增产品，并将中台已删除的产品标记为「已删除」状态。
            </div>
            <div className="text-xs text-muted-foreground">
              <p>&bull; 同步范围：全部产品</p>
              <p>&bull; 更新策略：以中台产品ID为唯一标识进行 upsert</p>
              <p>&bull; 删除处理：中台已删除的产品标记为「已删除」，不会真正删除</p>
              <p>&bull; 已删除的产品不可在上架时选择</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncOpen(false)}>取消</Button>
            <Button onClick={handleSync} disabled={syncing}>{syncing ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />同步中...</> : '开始同步'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Variant Detail Dialog */}
      <Dialog open={variantOpen} onOpenChange={setVariantOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>
              <Package className="inline mr-2 h-5 w-5 text-muted-foreground" />
              {variantProduct?.name || '产品规格'}
            </DialogTitle>
          </DialogHeader>

          {variantLoading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : variants.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              该产品暂无规格信息
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4">
              {/* Summary: colors and sizes */}
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-border p-3">
                  <div className="text-xs font-medium text-muted-foreground mb-2">颜色 ({new Set(variants.map((v) => (v.attributes as Record<string, unknown>)?.color).filter(Boolean)).size})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...new Set(variants.map((v) => (v.attributes as Record<string, unknown>)?.color).filter(Boolean))].map((color) => (
                      <span key={String(color)} className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs">{String(color)}</span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <div className="text-xs font-medium text-muted-foreground mb-2">尺码 ({new Set(variants.map((v) => (v.attributes as Record<string, unknown>)?.size).filter(Boolean)).size})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...new Set(variants.map((v) => (v.attributes as Record<string, unknown>)?.size).filter(Boolean))].map((size) => (
                      <span key={String(size)} className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs">{String(size)}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Variant table */}
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 px-2 text-left font-medium">SKU</th>
                    <th className="py-2 px-2 text-left font-medium">颜色</th>
                    <th className="py-2 px-2 text-left font-medium">尺码</th>
                    <th className="py-2 px-2 text-left font-medium">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {variants.map((v) => {
                    const color = (v.attributes as Record<string, unknown>)?.color;
                    const size = (v.attributes as Record<string, unknown>)?.size;
                    return (
                      <tr key={v.id} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="py-1.5 px-2 font-mono text-xs">{v.sku}</td>
                        <td className="py-1.5 px-2">{color ? String(color) : '-'}</td>
                        <td className="py-1.5 px-2">{size ? String(size) : '-'}</td>
                        <td className="py-1.5 px-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${v.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                            {v.is_active ? '启用' : '停用'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="text-xs text-muted-foreground">共 {variants.length} 个规格</div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setVariantOpen(false)}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 图片预览 */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="产品图片预览"
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            onClick={() => setPreviewImage(null)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
