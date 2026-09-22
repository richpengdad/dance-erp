'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiCall } from '@/hooks/use-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Plus, Search, Box, Edit2, Trash2, Ruler } from 'lucide-react';

interface PackageBox {
  id: string;
  name: string;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  weight_kg: string | null;
  brand_id: string | null;
  company_id: string;
  is_active: boolean;
  remark: string | null;
  brand?: { id: string; name: string } | null;
}

interface Brand {
  id: string;
  name: string;
  company_id: string;
}

export default function PackageBoxesPage() {
  const [boxes, setBoxes] = useState<PackageBox[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    length_cm: '',
    width_cm: '',
    height_cm: '',
    weight_kg: '',
    brand_id: '',
    remark: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{ items: PackageBox[] }>(`/api/package-boxes?search=${encodeURIComponent(search)}`, 'GET');
    if (res.success && res.data) {
      setBoxes(res.data.items || []);
    }
    setLoading(false);
  }, [search]);

  const loadBrands = useCallback(async () => {
    const res = await apiCall<{ items: Brand[] }>('/api/brands?pageSize=100', 'GET');
    if (res.success && res.data) {
      setBrands(res.data.items || []);
    }
  }, []);

  useEffect(() => {
    loadData();
    loadBrands();
  }, [loadData, loadBrands]);

  const handleSave = async () => {
    if (!form.name.trim()) {
      alert('包装盒名称不能为空');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      length_cm: form.length_cm || null,
      width_cm: form.width_cm || null,
      height_cm: form.height_cm || null,
      weight_kg: form.weight_kg || null,
      brand_id: form.brand_id || null,
      company_id: 'c-default',
      remark: form.remark || null,
    };

    if (editingId) {
      const res = await apiCall(`/api/package-boxes/${editingId}`, 'PUT', payload);
      if (res.success) {
        alert('包装盒更新成功');
        setDialogOpen(false);
        loadData();
      } else {
        alert(res.error || '更新失败');
      }
    } else {
      const res = await apiCall('/api/package-boxes', 'POST', payload);
      if (res.success) {
        alert('包装盒创建成功');
        setDialogOpen(false);
        loadData();
      } else {
        alert(res.error || '创建失败');
      }
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此包装盒？')) return;
    const res = await apiCall(`/api/package-boxes/${id}`, 'DELETE');
    if (res.success) {
      alert('删除成功');
      loadData();
    } else {
      alert(res.error || '删除失败');
    }
  };

  const openEdit = (box: PackageBox) => {
    setEditingId(box.id);
    setForm({
      name: box.name,
      length_cm: box.length_cm || '',
      width_cm: box.width_cm || '',
      height_cm: box.height_cm || '',
      weight_kg: box.weight_kg || '',
      brand_id: box.brand_id || '',
      remark: box.remark || '',
    });
    setDialogOpen(true);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: '', length_cm: '', width_cm: '', height_cm: '', weight_kg: '', brand_id: '', remark: '' });
    setDialogOpen(true);
  };

  const formatDimensions = (box: PackageBox) => {
    const parts = [box.length_cm, box.width_cm, box.height_cm].filter(Boolean);
    if (parts.length === 0) return '-';
    return `${parts.join(' x ')} cm`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">包装盒管理</h1>
          <p className="text-sm text-muted-foreground mt-0.5">管理产品的包装盒规格标准</p>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4 mr-1" />新建包装盒
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="搜索包装盒名称..."
            className="pl-8"
          />
        </div>
        <Button variant="outline" size="sm" onClick={loadData}>刷新</Button>
      </div>

      <div className="rounded-lg border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0 z-10">
              <tr className="border-b border-border">
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">包装盒名称</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">尺寸 (长x宽x高)</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">重量</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">品牌</th>
                <th className="py-2 px-3 text-center font-medium text-muted-foreground">状态</th>
                <th className="py-2 px-3 text-right font-medium text-muted-foreground">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">加载中...</td></tr>
              ) : boxes.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">暂无数据</td></tr>
              ) : (
                boxes.map((box) => (
                  <tr key={box.id} className="border-b border-border/50 hover:bg-muted/20">
                    <td className="py-2 px-3 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Box className="h-3.5 w-3.5 text-muted-foreground" />
                        {box.name}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Ruler className="h-3 w-3" />
                        {formatDimensions(box)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-muted-foreground">
                      {box.weight_kg ? `${box.weight_kg} kg` : '-'}
                    </td>
                    <td className="py-2 px-3 text-muted-foreground">
                      {box.brand?.name || '无品牌'}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        box.is_active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}>
                        {box.is_active ? '启用' : '停用'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => openEdit(box)}>
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-destructive" onClick={() => handleDelete(box.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditingId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? '编辑包装盒' : '新建包装盒'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm font-medium">包装盒名称 <span className="text-destructive">*</span></Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="如：中盒A、大盒B"
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-sm font-medium">长 (cm)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.length_cm}
                  onChange={(e) => setForm({ ...form, length_cm: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium">宽 (cm)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.width_cm}
                  onChange={(e) => setForm({ ...form, width_cm: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium">高 (cm)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.height_cm}
                  onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm font-medium">重量 (kg)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={form.weight_kg}
                  onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium">品牌</Label>
                <select
                  value={form.brand_id}
                  onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">无品牌</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium">备注</Label>
              <Input
                value={form.remark}
                onChange={(e) => setForm({ ...form, remark: e.target.value })}
                placeholder="可选"
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave} disabled={saving || !form.name.trim()}>
              {saving ? '保存中...' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
