'use client';

import { useState, useEffect, useRef } from 'react';
import { Plus, Pencil, Trash2, Building2, Upload, FileText, X, Loader2 } from 'lucide-react';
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
  business_license: string;
  is_active: boolean;
  remark: string;
}

const emptyForm: FormState = { name: '', code: '', legal_name: '', tax_id: '', business_license: '', is_active: true, remark: '' };

export default function CompaniesPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [licenseUrl, setLicenseUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, total, loading, page, setPage, refresh } = useApiList<Company>('/api/companies', {
    search, status: statusFilter,
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setLicenseUrl(null);
    setDialogOpen(true);
  };

  const openEdit = async (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name, code: c.code, legal_name: c.legal_name || '', tax_id: c.tax_id || '',
      business_license: c.business_license || '', is_active: c.is_active, remark: c.remark || '',
    });
    setLicenseUrl(c.business_license_url || null);
    // Fetch detail to get presigned URL
    if (c.business_license) {
      const res = await apiCall<Company>(`/api/companies/${c.id}`, 'GET');
      if (res.success && res.data?.business_license_url) {
        setLicenseUrl(res.data.business_license_url);
      }
    }
    setDialogOpen(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: formData, credentials: 'same-origin' });
      const data = await res.json();
      if (data.success) {
        setForm({ ...form, business_license: data.data.key });
        setLicenseUrl(data.data.url);
      } else {
        alert(data.error || '上传失败');
      }
    } catch {
      alert('上传失败，请重试');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeLicense = () => {
    setForm({ ...form, business_license: '' });
    setLicenseUrl(null);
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
      <div className="flex items-center justify-end">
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
          <Th>编码</Th><Th>公司名称</Th><Th>法定代表人</Th><Th>营业执照</Th><Th>状态</Th><Th>创建时间</Th><Th className="text-right">操作</Th>
        </>}
      >
        {data.map((c) => (
          <tr key={c.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-mono text-xs">{c.code}</Td>
            <Td className="font-medium"><Building2 className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{c.name}</Td>
            <Td>{c.legal_name || '-'}</Td>
            <Td>
              {c.business_license ? (
                <span className="inline-flex items-center gap-1 text-primary">
                  <FileText className="h-3.5 w-3.5" />
                  <span className="text-xs">已上传</span>
                </span>
              ) : (
                <span className="text-muted-foreground text-xs">-</span>
              )}
            </Td>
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
            <div className="col-span-2 space-y-1.5">
              <Label>营业执照</Label>
              {form.business_license ? (
                <div className="flex items-center gap-2 rounded-lg border border-input bg-muted/30 px-3 py-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="flex-1 text-sm truncate">营业执照附件已上传</span>
                  {licenseUrl && (
                    <a href={licenseUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">预览</a>
                  )}
                  <Button type="button" variant="ghost" size="sm" onClick={removeLicense} className="h-6 w-6 p-0 text-destructive">
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/20 px-3 py-6 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  {uploading ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> 上传中...</>
                  ) : (
                    <><Upload className="h-4 w-4" /> 点击上传营业执照（JPG/PNG/PDF，最大10MB）</>
                  )}
                </div>
              )}
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleUpload} className="hidden" />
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
