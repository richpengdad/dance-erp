'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Company } from '@/lib/types';

interface FormState {
  name: string;
  code: string;
  legal_name: string;
  tax_id: string;
  address: string;
  contact_person: string;
  contact_phone: string;
  is_active: boolean;
  remark: string;
}

const emptyForm: FormState = { name: '', code: '', legal_name: '', tax_id: '', address: '', contact_person: '', contact_phone: '', is_active: true, remark: '' };

export default function CompaniesPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, total, loading, page, setPage, refresh } = useApiList<Company>('/api/companies', {
    search, status: statusFilter,
  });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({ name: c.name, code: c.code, legal_name: c.legal_name || '', tax_id: c.tax_id || '', address: c.address || '', contact_person: c.contact_person || '', contact_phone: c.contact_phone || '', is_active: c.is_active, remark: c.remark || '' });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.code) return;
    setSaving(true);
    const res = editing
      ? await apiCall(`/api/companies/${editing.id}`, 'PUT', form)
      : await apiCall('/api/companies', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); }
    else alert(res.error);
  };

  const toggleActive = async (c: Company) => {
    const res = await apiCall(`/api/companies/${c.id}`, 'PATCH', { is_active: !c.is_active });
    if (res.success) refresh();
    else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/companies/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); }
    else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">公司主体管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理跨境电商运营的公司主体，支持多公司数据隔离</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增公司</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索公司名称、编码..."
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
        columns={<>
          <Th>编码</Th><Th>公司名称</Th><Th>法定代表人/联系人</Th><Th>联系电话</Th><Th>状态</Th><Th>创建时间</Th><Th className="text-right">操作</Th>
        </>}
      >
        {data.map((c) => (
          <tr key={c.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-mono text-xs">{c.code}</Td>
            <Td className="font-medium"><Building2 className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{c.name}</Td>
            <Td>{c.contact_person || c.legal_name || '-'}</Td>
            <Td>{c.contact_phone || '-'}</Td>
            <Td><StatusBadge active={c.is_active} /></Td>
            <Td className="text-muted-foreground">{new Date(c.created_at).toLocaleDateString('zh-CN')}</Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(c)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => toggleActive(c)}>
                  <Switch checked={c.is_active} className="scale-75" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(c.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑公司' : '新增公司'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>公司编码 *</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="如: DF" disabled={!!editing} />
            </div>
            <div className="space-y-1.5">
              <Label>公司名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="公司全称" />
            </div>
            <div className="space-y-1.5">
              <Label>法定代表人</Label>
              <Input value={form.legal_name} onChange={(e) => setForm({ ...form, legal_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>税号</Label>
              <Input value={form.tax_id} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>联系人</Label>
              <Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>联系电话</Label>
              <Input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>地址</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>备注</Label>
              <Textarea value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} rows={2} />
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

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除此公司吗？删除后相关数据将无法恢复。</AlertDialogDescription>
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
