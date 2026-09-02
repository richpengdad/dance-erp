'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { SysUser, Company, Role } from '@/lib/types';

interface FormState {
  username: string;
  display_name: string;
  email: string;
  phone: string;
  default_company_id: string;
  company_ids: string[];
  role_ids: string[];
  is_active: boolean;
}

const emptyForm: FormState = { username: '', display_name: '', email: '', phone: '', default_company_id: '', company_ids: [], role_ids: [], is_active: true };

export default function UsersPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SysUser | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; roles: Role[] }>('/api/options', 'GET');
      if (res.success && res.data) { setCompanies(res.data.companies); setRoles(res.data.roles); }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<SysUser>('/api/users', {
    search, companyId: companyFilter,
  });

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, company_ids: companyFilter ? [companyFilter] : [], default_company_id: companyFilter }); setDialogOpen(true); };
  const openEdit = (u: SysUser) => {
    const userCompanies = (u as SysUser & { user_companies?: Array<{ company_id: string; is_default: boolean }> }).user_companies || [];
    const userRoles = (u as SysUser & { user_roles?: Array<{ role_id: string }> }).user_roles || [];
    setEditing(u);
    setForm({
      username: u.username,
      display_name: u.display_name,
      email: u.email || '',
      phone: u.phone || '',
      default_company_id: u.default_company_id || '',
      company_ids: userCompanies.map((uc) => uc.company_id),
      role_ids: userRoles.map((ur) => ur.role_id),
      is_active: u.is_active,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.username || !form.display_name) { alert('用户名和显示名为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/users/${editing.id}`, 'PUT', form) : await apiCall('/api/users', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const toggleActive = async (u: SysUser) => {
    const res = await apiCall(`/api/users/${u.id}`, 'PATCH', { is_active: !u.is_active });
    if (res.success) refresh(); else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/users/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const toggleCompanyId = (id: string) => {
    setForm((f) => ({
      ...f,
      company_ids: f.company_ids.includes(id) ? f.company_ids.filter((c) => c !== id) : [...f.company_ids, id],
    }));
  };

  const toggleRoleId = (id: string) => {
    setForm((f) => ({
      ...f,
      role_ids: f.role_ids.includes(id) ? f.role_ids.filter((r) => r !== id) : [...f.role_ids, id],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">用户管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理用户账号，支持多公司关联及默认公司设置</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增用户</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索用户名、姓名、邮箱..."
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
        columns={<><Th>用户名</Th><Th>姓名</Th><Th>邮箱</Th><Th>电话</Th><Th>关联公司</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((u) => {
          const userCompanies = (u as SysUser & { user_companies?: Array<{ companies?: Company }> }).user_companies || [];
          return (
            <tr key={u.id} className="border-b border-border hover:bg-muted/30 transition-colors">
              <Td className="font-mono text-xs">{u.username}</Td>
              <Td className="font-medium"><User className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{u.display_name}</Td>
              <Td className="text-muted-foreground">{u.email || '-'}</Td>
              <Td>{u.phone || '-'}</Td>
              <Td className="max-w-xs truncate">{userCompanies.map((uc: { companies?: Company }) => uc.companies?.name).join(', ') || '-'}</Td>
              <Td><StatusBadge active={u.is_active} /></Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(u)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => toggleActive(u)}><Switch checked={u.is_active} className="scale-75" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteId(u.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Td>
            </tr>
          );
        })}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? '编辑用户' : '新增用户'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>用户名 *</Label>
              <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} disabled={!!editing} />
            </div>
            <div className="space-y-1.5">
              <Label>显示名 *</Label>
              <Input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>邮箱</Label>
              <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>电话</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2 py-2">
            <Label>关联公司 (可多选)</Label>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
              {companies.map((c) => (
                <div key={c.id} className="flex items-center gap-2">
                  <Checkbox checked={form.company_ids.includes(c.id)} onCheckedChange={() => toggleCompanyId(c.id)} />
                  <span className="text-sm">{c.name}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 py-2">
            <Label>默认公司</Label>
            <select value={form.default_company_id} onChange={(e) => setForm({ ...form, default_company_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">请选择</option>
              {companies.filter((c) => form.company_ids.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-2 py-2">
            <Label>角色</Label>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
              {roles.map((r) => (
                <div key={r.id} className="flex items-center gap-2">
                  <Checkbox checked={form.role_ids.includes(r.id)} onCheckedChange={() => toggleRoleId(r.id)} />
                  <span className="text-sm">{r.name}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 py-2">
            <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
            <Label>启用</Label>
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
            <AlertDialogDescription>确定要删除此用户吗？</AlertDialogDescription>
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
