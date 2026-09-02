'use client';

import { useState, useEffect } from 'react';
import { Pencil, Trash2, Link2, Layers, DollarSign, ToggleLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { StoreProduct, Company, Store, Product } from '@/lib/types';

const statusLabels: Record<string, { text: string; color: string }> = {
  pending: { text: '待铺货', color: 'bg-gray-100 text-gray-500' },
  listed: { text: '已上架', color: 'bg-emerald-100 text-emerald-700' },
  unlisted: { text: '已下架', color: 'bg-amber-100 text-amber-700' },
  error: { text: '异常', color: 'bg-red-100 text-red-700' },
};

export default function StoreProductsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editItem, setEditItem] = useState<StoreProduct | null>(null);
  const [editForm, setEditForm] = useState({ price: '', compare_at_price: '', stock_qty: '0', status: 'pending', listing_title: '', listing_url: '' });
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [batchAction, setBatchAction] = useState<'distribute' | 'price_update' | 'status_update' | null>(null);

  // Distribute form
  const [distProducts, setDistProducts] = useState('');
  const [distStores, setDistStores] = useState('');
  // Price update form
  const [batchPrice, setBatchPrice] = useState('');
  // Status update form
  const [batchStatus, setBatchStatus] = useState('listed');

  const { data, total, loading, page, setPage, refresh } = useApiList<StoreProduct>('/api/store-products', {
    search, status: statusFilter, companyId: companyFilter,
  });

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[] }>('/api/options', 'GET');
      if (res.success && res.data) setCompanies(res.data.companies);
    })();
  }, []);

  const toggleSelect = (id: string) => {
    setSelected((s) => { const ns = new Set(s); ns.has(id) ? ns.delete(id) : ns.add(id); return ns; });
  };
  const toggleAll = () => {
    if (selected.size === data.length) setSelected(new Set());
    else setSelected(new Set(data.map((d) => d.id)));
  };

  const openEdit = (sp: StoreProduct) => {
    setEditItem(sp);
    setEditForm({ price: sp.price || '', compare_at_price: sp.compare_at_price || '', stock_qty: String(sp.stock_qty), status: sp.status, listing_title: sp.listing_title || '', listing_url: sp.listing_url || '' });
  };

  const handleSave = async () => {
    if (!editItem) return;
    setSaving(true);
    const res = await apiCall(`/api/store-products/${editItem.id}`, 'PUT', editForm);
    setSaving(false);
    if (res.success) { setEditItem(null); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/store-products/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const handleBatch = async () => {
    if (!batchAction) return;
    setSaving(true);
    let body: unknown = {};
    if (batchAction === 'distribute') {
      body = {
        action: 'distribute',
        product_ids: distProducts.split('\n').filter(Boolean),
        store_ids: distStores.split('\n').filter(Boolean),
      };
    } else if (batchAction === 'price_update') {
      const items = Array.from(selected).map((id) => ({ id, price: batchPrice }));
      body = { action: 'price_update', items };
    } else if (batchAction === 'status_update') {
      body = { action: 'status_update', ids: Array.from(selected), status: batchStatus };
    }
    const res = await apiCall('/api/store-products/batch', 'POST', body);
    setSaving(false);
    if (res.success) { alert(res.message); setBatchAction(null); setSelected(new Set()); refresh(); }
    else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">店铺产品管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">店铺产品关联，支持批量铺货、改价及状态维护</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setBatchAction('distribute')}><Layers className="h-4 w-4 mr-1" />批量铺货</Button>
          <Button variant="outline" disabled={selected.size === 0} onClick={() => setBatchAction('price_update')}><DollarSign className="h-4 w-4 mr-1" />批量改价</Button>
          <Button variant="outline" disabled={selected.size === 0} onClick={() => setBatchAction('status_update')}><ToggleLeft className="h-4 w-4 mr-1" />批量状态</Button>
        </div>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索产品名称、SKU..."
        filters={
          <>
            <select value={companyFilter} onChange={(e) => { setCompanyFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部公司</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部状态</option>
              <option value="pending">待铺货</option>
              <option value="listed">已上架</option>
              <option value="unlisted">已下架</option>
              <option value="error">异常</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<>
          <Th className="w-10"><Checkbox checked={selected.size > 0 && selected.size === data.length} onCheckedChange={toggleAll} /></Th>
          <Th>店铺</Th><Th>产品</Th><Th>上架标题</Th><Th>价格</Th><Th>库存</Th><Th>状态</Th><Th className="text-right">操作</Th>
        </>}
      >
        {data.map((sp) => (
          <tr key={sp.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td><Checkbox checked={selected.has(sp.id)} onCheckedChange={() => toggleSelect(sp.id)} /></Td>
            <Td className="text-sm">{sp.store?.name || '-'}</Td>
            <Td className="font-medium text-sm"><Link2 className="inline mr-1 h-3 w-3 text-muted-foreground" />{sp.product?.sku || '-'} {sp.product?.name || ''}</Td>
            <Td className="max-w-xs truncate text-sm text-muted-foreground">{sp.listing_title || '-'}</Td>
            <Td className="font-mono text-sm">{sp.price ? `${sp.currency} ${sp.price}` : '-'}</Td>
            <Td className="text-sm">{sp.stock_qty}</Td>
            <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[sp.status]?.color}`}>{statusLabels[sp.status]?.text}</span></Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(sp)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(sp.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Edit Dialog */}
      <Dialog open={!!editItem} onOpenChange={(v) => !v && setEditItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>编辑店铺产品</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2 space-y-1.5">
              <Label>上架标题</Label>
              <Input value={editForm.listing_title} onChange={(e) => setEditForm({ ...editForm, listing_title: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Listing URL</Label>
              <Input value={editForm.listing_url} onChange={(e) => setEditForm({ ...editForm, listing_url: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>价格</Label>
              <Input value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} type="number" />
            </div>
            <div className="space-y-1.5">
              <Label>划线价</Label>
              <Input value={editForm.compare_at_price} onChange={(e) => setEditForm({ ...editForm, compare_at_price: e.target.value })} type="number" />
            </div>
            <div className="space-y-1.5">
              <Label>库存</Label>
              <Input value={editForm.stock_qty} onChange={(e) => setEditForm({ ...editForm, stock_qty: e.target.value })} type="number" />
            </div>
            <div className="space-y-1.5">
              <Label>状态</Label>
              <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="pending">待铺货</option>
                <option value="listed">已上架</option>
                <option value="unlisted">已下架</option>
                <option value="error">异常</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>取消</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? '保存中...' : '保存'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Distribute Dialog */}
      <Dialog open={batchAction === 'distribute'} onOpenChange={(v) => !v && setBatchAction(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量铺货</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              将产品批量关联到多个店铺。每行输入一个 ID（产品ID或店铺ID），支持换行输入多个。
            </div>
            <div className="space-y-1.5">
              <Label>产品 ID（每行一个）</Label>
              <textarea value={distProducts} onChange={(e) => setDistProducts(e.target.value)} rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs" placeholder="product-id-1&#10;product-id-2" />
            </div>
            <div className="space-y-1.5">
              <Label>店铺 ID（每行一个）</Label>
              <textarea value={distStores} onChange={(e) => setDistStores(e.target.value)} rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs" placeholder="store-id-1&#10;store-id-2" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchAction(null)}>取消</Button>
            <Button onClick={handleBatch} disabled={saving}>{saving ? '处理中...' : '开始铺货'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Price Dialog */}
      <Dialog open={batchAction === 'price_update'} onOpenChange={(v) => !v && setBatchAction(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>批量改价</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">已选中 {selected.size} 个产品</p>
            <div className="space-y-1.5">
              <Label>新价格</Label>
              <Input value={batchPrice} onChange={(e) => setBatchPrice(e.target.value)} type="number" placeholder="0.00" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchAction(null)}>取消</Button>
            <Button onClick={handleBatch} disabled={saving}>{saving ? '处理中...' : '确认改价'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Status Dialog */}
      <Dialog open={batchAction === 'status_update'} onOpenChange={(v) => !v && setBatchAction(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>批量状态更新</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">已选中 {selected.size} 个产品</p>
            <div className="space-y-1.5">
              <Label>目标状态</Label>
              <select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="pending">待铺货</option>
                <option value="listed">已上架</option>
                <option value="unlisted">已下架</option>
                <option value="error">异常</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchAction(null)}>取消</Button>
            <Button onClick={handleBatch} disabled={saving}>{saving ? '处理中...' : '确认更新'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除此店铺产品关联吗？</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
