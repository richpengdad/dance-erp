'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Store, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Store as StoreType, Company, Brand, Platform, SysUser, Currency } from '@/lib/types';

interface FormState {
  name: string;
  store_code: string;
  jst_shop_id: string;
  company_id: string;
  brand_id: string;
  platform_id: string;
  operator_ids: string;
  currency: string;
  status: string;
}

const emptyForm: FormState = { name: '', store_code: '', jst_shop_id: '', company_id: '', brand_id: '', platform_id: '', operator_ids: '', currency: 'USD', status: 'active' };

const statusLabels: Record<string, { text: string; color: string }> = {
  active: { text: '运营中', color: 'bg-emerald-100 text-emerald-700' },
  inactive: { text: '未运营', color: 'bg-gray-100 text-gray-500' },
  suspended: { text: '已暂停', color: 'bg-red-100 text-red-700' },
};

export default function StoresPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StoreType | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [users, setUsers] = useState<SysUser[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[]; platforms: Platform[]; currencies: Currency[] }>('/api/options', 'GET');
      if (res.success && res.data) {
        setCompanies(res.data.companies);
        setBrands(res.data.brands);
        setPlatforms(res.data.platforms);
        setCurrencies(res.data.currencies || []);
      }
      const userRes = await apiCall<{ items: SysUser[] }>('/api/users?pageSize=200', 'GET');
      if (userRes.success && userRes.data) setUsers(userRes.data.items);
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<StoreType>('/api/stores', {
    search, companyId: companyFilter, brandId: brandFilter, platformId: platformFilter, status: statusFilter,
  });

  const selectedOperatorIds = form.operator_ids ? form.operator_ids.split(',').filter(Boolean) : [];

  const toggleOperator = (userId: string) => {
    const current = new Set(selectedOperatorIds);
    if (current.has(userId)) current.delete(userId);
    else current.add(userId);
    setForm({ ...form, operator_ids: [...current].join(',') });
  };

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, company_id: companyFilter }); setDialogOpen(true); };
  const openEdit = (s: StoreType) => {
    setEditing(s);
    setForm({ name: s.name, store_code: s.store_code || '', jst_shop_id: s.jst_shop_id || '', company_id: s.company_id, brand_id: s.brand_id || '', platform_id: s.platform_id, operator_ids: s.operator_ids || '', currency: s.currency || 'USD', status: s.status });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.company_id || !form.platform_id) { alert('店铺名称、公司和平台为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/stores/${editing.id}`, 'PUT', form) : await apiCall('/api/stores', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/stores/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const filteredBrands = editing
    ? brands
    : brands.filter((b) => !form.company_id || b.company_id === form.company_id);
  const selectedOperatorUsers = users.filter((u) => selectedOperatorIds.includes(u.id));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增店铺</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索店铺名称..."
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
            <select value={platformFilter} onChange={(e) => { setPlatformFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部平台</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部状态</option>
              <option value="active">运营中</option>
              <option value="inactive">未运营</option>
              <option value="suspended">已暂停</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>店铺名称</Th><Th>聚水潭ID</Th><Th>公司</Th><Th>品牌</Th><Th>平台</Th><Th>币种</Th><Th>运营人员</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((s) => (
          <tr key={s.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-medium"><Store className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{s.name}</Td>
            <Td className="font-mono text-sm">
              {s.jst_shop_id || <span className="text-muted-foreground text-xs">-</span>}
              {s.link_mode === 'jushuitan' && (
                <span className="ml-1 rounded bg-violet-100 px-1 py-0.5 text-[10px] text-violet-700">聚水潭同步</span>
              )}
            </Td>
            <Td>{s.company?.name || '-'}</Td>
            <Td>{s.brand?.name || '-'}</Td>
            <Td>{s.platform?.name || '-'}</Td>
            <Td className="font-mono text-sm">{s.currency || 'USD'}</Td>
            <Td>
              {s.operators && s.operators.length > 0
                ? s.operators.map((o) => (
                  <span key={o.id} className="inline-flex items-center gap-1 mr-1 mb-1 rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-700">
                    {o.display_name || o.username}
                  </span>
                ))
                : <span className="text-muted-foreground text-xs">-</span>}
            </Td>
            <Td>
              <StatusBadge active={s.status === 'active'} activeText="运营中" inactiveText="已暂停" />
            </Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(s.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? '编辑店铺' : '新增店铺'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>店铺名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>聚水潭ID <span className="text-muted-foreground text-xs">(非必填)</span></Label>
              <Input value={form.jst_shop_id} onChange={(e) => setForm({ ...form, jst_shop_id: e.target.value })} placeholder="该店铺在聚水潭平台对应的ID" />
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
              <Label>平台 *</Label>
              <select value={form.platform_id} onChange={(e) => setForm({ ...form, platform_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择</option>
                {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>币种</Label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                {currencies.length > 0
                  ? currencies.map((c) => <option key={c.code} value={c.code}>{c.code} - {c.name} ({c.symbol})</option>)
                  : <option value="USD">USD - 美元 ($)</option>}
              </select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>运营人员 <span className="text-muted-foreground text-xs">(可多选，从用户列表选择)</span></Label>
              {/* Selected tags */}
              {selectedOperatorUsers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {selectedOperatorUsers.map((u) => (
                    <span key={u.id} className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-xs text-violet-700">
                      {u.display_name || u.username}
                      <button type="button" onClick={() => toggleOperator(u.id)} className="hover:text-violet-900"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
              {/* Selection list */}
              <div className="max-h-40 overflow-y-auto rounded-lg border border-input">
                {users.map((u) => {
                  const selected = selectedOperatorIds.includes(u.id);
                  return (
                    <label key={u.id} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted/50 ${selected ? 'bg-violet-50' : ''}`}>
                      <input type="checkbox" checked={selected} onChange={() => toggleOperator(u.id)} className="rounded" />
                      <span className="font-medium">{u.display_name || u.username}</span>
                      <span className="text-muted-foreground text-xs">{u.email}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>状态</Label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="active">运营中</option>
                <option value="inactive">未运营</option>
                <option value="suspended">已暂停</option>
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
            <AlertDialogDescription>确定要删除此店铺吗？</AlertDialogDescription>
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
