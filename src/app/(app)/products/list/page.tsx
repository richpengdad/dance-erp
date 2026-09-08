'use client';

import { useState, useEffect } from 'react';
import { Package, RefreshCw, Cloud, Store as StoreIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { Product, Company, Brand, Store } from '@/lib/types';

const statusLabels: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'bg-gray-100 text-gray-500' },
  active: { text: '上架', color: 'bg-emerald-100 text-emerald-700' },
  inactive: { text: '下架', color: 'bg-amber-100 text-amber-700' },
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
  const [syncCompanyId, setSyncCompanyId] = useState('');
  const [syncType, setSyncType] = useState<'FULL' | 'INCREMENTAL'>('INCREMENTAL');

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

  const handleSync = async () => {
    if (!syncCompanyId) { alert('请选择公司'); return; }
    setSyncing(true);
    const res = await apiCall('/api/products/sync', 'POST', { company_id: syncCompanyId, sync_type: syncType });
    setSyncing(false);
    if (res.success) {
      alert(res.message || '同步完成');
      setSyncOpen(false);
      refresh();
    } else {
      alert(res.error);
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
        searchPlaceholder="搜索 SKU、产品名称..."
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
              <option value="draft">草稿</option>
              <option value="active">上架</option>
              <option value="inactive">下架</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>SKU</Th><Th>产品名称</Th><Th>分类</Th><Th>品牌</Th><Th>规格数</Th><Th>上架店铺数</Th><Th>最新上架</Th><Th>同步时间</Th><Th>状态</Th></>}
      >
        {data.map((p) => (
          <tr key={p.id} className="border-b border-border hover:bg-muted/30 transition-colors">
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>中台产品同步</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              从数据中台拉取产品数据，支持全量同步和增量同步。同步将以 SKU + 公司为唯一标识进行 upsert。
            </div>
            <div className="space-y-1.5">
              <Label>公司 *</Label>
              <select value={syncCompanyId} onChange={(e) => setSyncCompanyId(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>同步方式</Label>
              <div className="flex gap-2">
                <button
                  onClick={() => setSyncType('INCREMENTAL')}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm ${syncType === 'INCREMENTAL' ? 'border-primary bg-primary/10 text-primary' : 'border-input bg-background'}`}
                >
                  增量同步（仅更新变更）
                </button>
                <button
                  onClick={() => setSyncType('FULL')}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm ${syncType === 'FULL' ? 'border-primary bg-primary/10 text-primary' : 'border-input bg-background'}`}
                >
                  全量同步（拉取全部）
                </button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncOpen(false)}>取消</Button>
            <Button onClick={handleSync} disabled={syncing}>{syncing ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />同步中...</> : '开始同步'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
