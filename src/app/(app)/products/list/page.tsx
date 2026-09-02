'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Package, RefreshCw, Cloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Product, Company, Brand } from '@/lib/types';

interface FormState {
  sku: string;
  name: string;
  name_en: string;
  category: string;
  brand_id: string;
  company_id: string;
  cost_price: string;
  cost_currency: string;
  status: string;
}

const emptyForm: FormState = { sku: '', name: '', name_en: '', category: '', brand_id: '', company_id: '', cost_price: '', cost_currency: 'CNY', status: 'draft' };

const statusLabels: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'bg-gray-100 text-gray-500' },
  active: { text: '上架', color: 'bg-emerald-100 text-emerald-700' },
  inactive: { text: '下架', color: 'bg-amber-100 text-amber-700' },
};

export default function ProductsListPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncUrl, setSyncUrl] = useState('');
  const [syncCompanyId, setSyncCompanyId] = useState('');

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[] }>('/api/options', 'GET');
      if (res.success && res.data) { setCompanies(res.data.companies); setBrands(res.data.brands); }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<Product>('/api/products', {
    search, companyId: companyFilter, brandId: brandFilter, status: statusFilter,
  });

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, company_id: companyFilter }); setDialogOpen(true); };
  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({ sku: p.sku, name: p.name, name_en: p.name_en || '', category: p.category || '', brand_id: p.brand_id || '', company_id: p.company_id, cost_price: p.cost_price || '', cost_currency: p.cost_currency, status: p.status });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.sku || !form.name || !form.company_id) { alert('SKU、名称和公司为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/products/${editing.id}`, 'PUT', form) : await apiCall('/api/products', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/products/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const handleSync = async () => {
    if (!syncCompanyId) { alert('请选择公司'); return; }
    setSyncing(true);
    const res = await apiCall('/api/products/sync', 'POST', { company_id: syncCompanyId, mid_platform_url: syncUrl });
    setSyncing(false);
    if (res.success) { alert(res.message || '同步完成'); setSyncOpen(false); refresh(); }
    else alert(res.error);
  };

  const filteredBrands = brands.filter((b) => !form.company_id || b.company_id === form.company_id);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">产品管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">通过 RESTful API 对接自研中台，同步产品数据</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setSyncOpen(true)}><Cloud className="h-4 w-4 mr-1" />中台同步</Button>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增产品</Button>
        </div>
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
        columns={<><Th>SKU</Th><Th>产品名称</Th><Th>分类</Th><Th>品牌</Th><Th>成本价</Th><Th>币种</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((p) => (
          <tr key={p.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-mono text-xs">{p.sku}</Td>
            <Td className="font-medium"><Package className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{p.name}</Td>
            <Td>{p.category || '-'}</Td>
            <Td>{p.brand?.name || '-'}</Td>
            <Td className="font-mono">{p.cost_price || '-'}</Td>
            <Td>{p.cost_currency}</Td>
            <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[p.status]?.color}`}>{statusLabels[p.status]?.text}</span></Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(p.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Sync Dialog */}
      <Dialog open={syncOpen} onOpenChange={setSyncOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>中台产品同步</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              通过 RESTful API 从自研中台拉取产品数据，支持增量更新。同步过程中将以 SKU 为唯一标识进行 upsert。
            </div>
            <div className="space-y-1.5">
              <Label>公司 *</Label>
              <select value={syncCompanyId} onChange={(e) => setSyncCompanyId(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>中台 API 地址</Label>
              <Input value={syncUrl} onChange={(e) => setSyncUrl(e.target.value)} placeholder="https://mid-platform.example.com/api (留空使用默认)" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncOpen(false)}>取消</Button>
            <Button onClick={handleSync} disabled={syncing}>{syncing ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />同步中...</> : '开始同步'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? '编辑产品' : '新增产品'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>SKU *</Label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} disabled={!!editing} />
            </div>
            <div className="space-y-1.5">
              <Label>产品名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>英文名</Label>
              <Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>分类</Label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="如: 舞蹈裙/练功服" />
            </div>
            <div className="space-y-1.5">
              <Label>公司 *</Label>
              <select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value, brand_id: '' })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>品牌</Label>
              <select value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">无</option>
                {filteredBrands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>成本价</Label>
              <Input value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} placeholder="0.00" type="number" />
            </div>
            <div className="space-y-1.5">
              <Label>成本币种</Label>
              <select value={form.cost_currency} onChange={(e) => setForm({ ...form, cost_currency: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="CNY">CNY</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>状态</Label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="draft">草稿</option>
                <option value="active">上架</option>
                <option value="inactive">下架</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? '保存中...' : '保存'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除此产品吗？</AlertDialogDescription>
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
