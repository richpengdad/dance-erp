'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Role, Menu, Company } from '@/lib/types';

interface FormState {
  name: string;
  code: string;
  company_id: string;
  data_scope: string;
  description: string;
  is_active: boolean;
  menu_ids: string[];
}

const emptyForm: FormState = { name: '', code: '', company_id: '', data_scope: 'self', description: '', is_active: true, menu_ids: [] };

export default function RolesPage() {
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [menuTree, setMenuTree] = useState<Menu[]>([]);

  useEffect(() => {
    (async () => {
      const [optRes, menuRes] = await Promise.all([
        apiCall<{ companies: Company[] }>('/api/options', 'GET'),
        apiCall<{ tree: Menu[] }>('/api/menus', 'GET'),
      ]);
      if (optRes.success && optRes.data) setCompanies(optRes.data.companies);
      if (menuRes.success && menuRes.data) setMenuTree(menuRes.data.tree);
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<Role>('/api/roles', { search });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = async (r: Role) => {
    const res = await apiCall<Role & { menu_ids: string[] }>(`/api/roles/${r.id}`, 'GET');
    if (res.success && res.data) {
      setEditing(res.data);
      setForm({
        name: res.data.name,
        code: res.data.code,
        company_id: res.data.company_id || '',
        data_scope: res.data.data_scope,
        description: res.data.description || '',
        is_active: res.data.is_active,
        menu_ids: res.data.menu_ids || [],
      });
      setDialogOpen(true);
    }
  };

  const handleSave = async () => {
    if (!form.name) { alert('角色名称为必填项'); return; }
    setSaving(true);
    const payload = { ...form };
    if (!editing) {
      // Auto-generate code for new roles
      payload.code = `role_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    }
    const res = editing ? await apiCall(`/api/roles/${editing.id}`, 'PUT', payload) : await apiCall('/api/roles', 'POST', payload);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const toggleActive = async (r: Role) => {
    const res = await apiCall(`/api/roles/${r.id}`, 'PATCH', { is_active: !r.is_active });
    if (res.success) refresh(); else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/roles/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const toggleMenuId = (id: string) => {
    setForm((f) => {
      if (f.menu_ids.includes(id)) {
        // Unchecking: remove this menu and all its children
        const childIds = getAllChildIds(menuTree, id);
        return { ...f, menu_ids: f.menu_ids.filter((m) => m !== id && !childIds.includes(m)) };
      } else {
        // Checking: add this menu
        return { ...f, menu_ids: [...f.menu_ids, id] };
      }
    });
  };

  const toggleParentMenu = (menu: Menu) => {
    setForm((f) => {
      const childIds = (menu.children || []).map((c) => c.id);
      const allChildrenChecked = childIds.length > 0 && childIds.every((cid) => f.menu_ids.includes(cid));
      if (allChildrenChecked) {
        // Uncheck all children
        return { ...f, menu_ids: f.menu_ids.filter((m) => m !== menu.id && !childIds.includes(m)) };
      } else {
        // Check parent and all children
        return { ...f, menu_ids: [...new Set([...f.menu_ids, menu.id, ...childIds])] };
      }
    });
  };

  const getAllChildIds = (menus: Menu[], parentId: string): string[] => {
    const result: string[] = [];
    for (const m of menus) {
      if (m.id === parentId) {
        if (m.children) {
          for (const c of m.children) {
            result.push(c.id);
            result.push(...getAllChildIds(m.children, c.id));
          }
        }
      } else if (m.children) {
        result.push(...getAllChildIds(m.children, parentId));
      }
    }
    return result;
  };

  const isParentFullyChecked = (menu: Menu): boolean => {
    if (!menu.children || menu.children.length === 0) return form.menu_ids.includes(menu.id);
    return menu.children.every((c) => form.menu_ids.includes(c.id));
  };

  const isParentPartiallyChecked = (menu: Menu): boolean => {
    if (!menu.children || menu.children.length === 0) return false;
    return menu.children.some((c) => form.menu_ids.includes(c.id)) && !isParentFullyChecked(menu);
  };

  const renderMenuTree = (menus: Menu[], level = 0): React.ReactNode => {
    return menus.map((m) => {
      const hasChildren = m.children && m.children.length > 0;
      const isChecked = hasChildren ? isParentFullyChecked(m) : form.menu_ids.includes(m.id);
      const isPartial = hasChildren ? isParentPartiallyChecked(m) : false;
      return (
        <div key={m.id}>
          <div className="flex items-center gap-2 py-1" style={{ paddingLeft: `${level * 20}px` }}>
            <Checkbox
              checked={isPartial ? 'indeterminate' : isChecked}
              onCheckedChange={() => hasChildren ? toggleParentMenu(m) : toggleMenuId(m.id)}
            />
            <span className="text-sm font-medium">{m.name}</span>
            {m.permission_code && <span className="text-xs text-muted-foreground">({m.permission_code})</span>}
          </div>
          {hasChildren && m.children && renderMenuTree(m.children, level + 1)}
        </div>
      );
    });
  };

  const dataScopes = [
    { value: 'self', label: '仅本人' },
    { value: 'company', label: '本公司' },
    { value: 'all', label: '全部' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增角色</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索角色名称、编码..."
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>角色名称</Th><Th>编码</Th><Th>数据范围</Th><Th>关联公司</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((r) => (
          <tr key={r.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-medium"><Shield className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{r.name}</Td>
            <Td className="font-mono text-xs">{r.code}</Td>
            <Td>{dataScopes.find((d) => d.value === r.data_scope)?.label || r.data_scope}</Td>
            <Td>{r.company_id ? (r as Role & { company?: Company }).company?.name || r.company_id : '全局'}</Td>
            <Td><StatusBadge active={r.is_active} /></Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => toggleActive(r)}><Switch checked={r.is_active} className="scale-75" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(r.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? '编辑角色' : '新增角色'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label>角色名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>角色编码</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} disabled={!!editing} placeholder={editing ? '' : '创建时自动生成'} readOnly={!editing} className={!editing ? 'bg-muted text-muted-foreground' : ''} />
            </div>
            <div className="space-y-1.5">
              <Label>关联公司</Label>
              <select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">全局角色</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>数据范围</Label>
              <select value={form.data_scope} onChange={(e) => setForm({ ...form, data_scope: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                {dataScopes.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>描述</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
          </div>
          <div className="space-y-2 py-2">
            <Label>菜单/权限分配</Label>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-border p-3">
              {renderMenuTree(menuTree)}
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
            <AlertDialogDescription>确定要删除此角色吗？</AlertDialogDescription>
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
