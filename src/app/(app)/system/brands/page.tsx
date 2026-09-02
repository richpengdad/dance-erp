'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Brand, Company } from '@/lib/types';

interface FormState {
  name: string;
  name_en: string;
  logo: string;
  company_id: string;
  description: string;
  is_active: boolean;
}

const emptyForm: FormState = { name: '', name_en: '', logo: '', company_id: '', description: '', is_active: true };

export default function BrandsPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[] }>('/api/options', 'GET');
      if (res.success && res.data) setCompanies(res.data.companies);
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<Brand>('/api/brands', {
    search, companyId: companyFilter,
  });

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, company_id: companyFilter }); setDialogOpen(true); };
  const openEdit = (b: Brand) => {
    setEditing(b);
    setForm({ name: b.name, name_en: b.name_en || '', logo: b.logo || '', company_id: b.company_id, description: b.description || '', is_active: b.is_active });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.company_id) { alert('品牌名称和所属公司为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/brands/${editing.id}`, 'PUT', form) : await apiCall('/api/brands', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const toggleActive = async (b: Brand) => {
    const res = await apiCall(`/api/brands/${b.id}`, 'PATCH', { is_active: !b.is_active });
    if (res.success) refresh(); else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/brands/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">品牌管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理品牌信息，品牌归属于公司主体</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增品牌</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索品牌名称..."
        filters={
          <select value={companyFilter} onChange={(e) => { setCompanyFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
            <option value="">全部公司</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>品牌名称</Th><Th>英文名</Th><Th>所属公司</Th><Th>状态</Th><Th>创建时间</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((b) => (
          <tr key={b.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-medium"><Tag className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{b.name}</Td>
            <Td className="text-muted-foreground">{b.name_en || '-'}</Td>
            <Td>{b.company?.name || '-'}</Td>
            <Td><StatusBadge active={b.is_active} /></Td>
            <Td className="text-muted-foreground">{new Date(b.created_at).toLocaleDateString('zh-CN')}</Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(b)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => toggleActive(b)}><Switch checked={b.is_active} className="scale-75" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(b.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? '编辑品牌' : '新增品牌'}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>品牌名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>英文名</Label>
              <Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>所属公司 *</Label>
              <select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Logo URL</Label>
              <Input value={form.logo} onChange={(e) => setForm({ ...form, logo: e.target.value })} placeholder="https://..." />
            </div>
            <div className="space-y-1.5">
              <Label>描述</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
              <Label>启用</Label>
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
            <AlertDialogDescription>确定要删除此品牌吗？</AlertDialogDescription>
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
