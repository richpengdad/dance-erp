'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Image as ImageIcon, FileText, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Material, Company, Brand } from '@/lib/types';

interface FormState {
  name: string;
  type: string;
  url: string;
  content: string;
  source: string;
  company_id: string;
  brand_id: string;
  is_local_override: boolean;
}

const emptyForm: FormState = { name: '', type: 'image', url: '', content: '', source: 'local', company_id: '', brand_id: '', is_local_override: false };

const typeIcons: Record<string, React.ComponentType<{ className?: string }>> = { image: ImageIcon, video: Video, text: FileText };

export default function MaterialsPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[] }>('/api/options', 'GET');
      if (res.success && res.data) { setCompanies(res.data.companies); setBrands(res.data.brands); }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<Material>('/api/materials', {
    search, companyId: companyFilter, brandId: brandFilter, type: typeFilter,
  });

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, company_id: companyFilter }); setDialogOpen(true); };
  const openEdit = (m: Material) => {
    setEditing(m);
    setForm({ name: m.name, type: m.type, url: m.url || '', content: m.content || '', source: m.source, company_id: m.company_id, brand_id: m.brand_id || '', is_local_override: m.is_local_override });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.company_id) { alert('素材名称和公司为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/materials/${editing.id}`, 'PUT', form) : await apiCall('/api/materials', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/materials/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">素材管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理产品素材，支持中台素材同步及本地素材覆盖</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增素材</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索素材名称..."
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
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部类型</option>
              <option value="image">图片</option>
              <option value="video">视频</option>
              <option value="text">文本</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>素材名称</Th><Th>类型</Th><Th>来源</Th><Th>公司</Th><Th>品牌</Th><Th>本地覆盖</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((m) => {
          const Icon = typeIcons[m.type] || ImageIcon;
          return (
            <tr key={m.id} className="border-b border-border hover:bg-muted/30 transition-colors">
              <Td className="font-medium"><Icon className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{m.name}</Td>
              <Td><span className="text-xs text-muted-foreground">{m.type}</span></Td>
              <Td>{m.source === 'mid_platform' ? <span className="text-xs text-blue-500">中台同步</span> : <span className="text-xs text-emerald-500">本地</span>}</Td>
              <Td className="text-sm">{m.company?.name || '-'}</Td>
              <Td className="text-sm">{m.brand?.name || '-'}</Td>
              <Td>{m.is_local_override ? <span className="text-xs text-amber-500">已覆盖</span> : <span className="text-xs text-muted-foreground">-</span>}</Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteId(m.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Td>
            </tr>
          );
        })}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? '编辑素材' : '新增素材'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2 space-y-1.5"><Label>素材名称 *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>类型</Label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="image">图片</option>
                <option value="video">视频</option>
                <option value="text">文本</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>来源</Label>
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="local">本地</option>
                <option value="mid_platform">中台同步</option>
              </select>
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
                {brands.filter((b) => !form.company_id || b.company_id === form.company_id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="col-span-2 space-y-1.5"><Label>URL</Label><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></div>
            <div className="col-span-2 space-y-1.5"><Label>内容 (文本素材)</Label><Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={3} /></div>
            <div className="flex items-center gap-2"><Switch checked={form.is_local_override} onCheckedChange={(v) => setForm({ ...form, is_local_override: v })} /><Label>本地覆盖中台素材</Label></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button><Button onClick={handleSave} disabled={saving}>{saving ? '保存中...' : '保存'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>确认删除</AlertDialogTitle><AlertDialogDescription>确定要删除此素材吗？</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
