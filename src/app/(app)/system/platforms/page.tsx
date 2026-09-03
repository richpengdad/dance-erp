'use client';

import { useState } from 'react';
import { Plus, Pencil, Trash2, Globe, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Platform } from '@/lib/types';

interface FormState {
  name: string;
  name_en: string;
  code: string;
  api_base_url: string;
  is_active: boolean;
  sort_order: number;
}

const emptyForm: FormState = { name: '', name_en: '', code: '', api_base_url: '', is_active: true, sort_order: 99 };

export default function PlatformsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Platform | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, total, loading, page, setPage, refresh } = useApiList<Platform>('/api/platforms', {
    search, status: statusFilter,
  });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (p: Platform) => {
    setEditing(p);
    setForm({ name: p.name, name_en: p.name_en || '', code: p.code, api_base_url: p.api_base_url || '', is_active: p.is_active, sort_order: p.sort_order });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.code) { alert('平台名称和编码为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/platforms/${editing.id}`, 'PUT', form) : await apiCall('/api/platforms', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const toggleActive = async (p: Platform) => {
    const res = await apiCall(`/api/platforms/${p.id}`, 'PATCH', { is_active: !p.is_active });
    if (res.success) refresh(); else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/platforms/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增平台</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索平台名称、编码..."
        filters={
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
            <option value="">全部状态</option>
            <option value="active">启用</option>
            <option value="inactive">停用</option>
          </select>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>平台名称</Th><Th>编码</Th><Th>API地址</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((p) => (
          <tr key={p.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-medium"><Globe className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{p.name}{p.is_system && <Lock className="inline ml-1 h-3 w-3 text-muted-foreground" />}</Td>
            <Td className="font-mono text-xs">{p.code}</Td>
            <Td className="text-xs text-muted-foreground">{p.api_base_url || '-'}</Td>
            <Td><StatusBadge active={p.is_active} /></Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => toggleActive(p)}><Switch checked={p.is_active} className="scale-75" /></Button>
                {!p.is_system && <Button variant="ghost" size="sm" onClick={() => setDeleteId(p.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? '编辑平台' : '新增平台'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>平台名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>平台编码 *</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="如: etsy" disabled={!!editing} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>英文名</Label>
              <Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>API Base URL</Label>
              <Input value={form.api_base_url} onChange={(e) => setForm({ ...form, api_base_url: e.target.value })} placeholder="https://api.platform.com" />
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
            <AlertDialogDescription>确定要删除此平台吗？</AlertDialogDescription>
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
