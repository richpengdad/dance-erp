'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, Paperclip, X, Search, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { CpcCertificate, Company, Brand, Product } from '@/lib/types';

interface FormState {
  product_id: string;
  color: string;
  status: 'applying' | 'valid';
  expires_at: string;
  attachment_url: string;
  attachment_name: string;
  remark: string;
}

const emptyForm: FormState = {
  product_id: '', color: '', status: 'valid', expires_at: '',
  attachment_url: '', attachment_name: '', remark: '',
};

export default function CpcCertificatesPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CpcCertificate | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteItem, setDeleteItem] = useState<CpcCertificate | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  // Product search state
  const [productSearch, setProductSearch] = useState('');
  const [productResults, setProductResults] = useState<Product[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Color options
  const [colorOptions, setColorOptions] = useState<string[]>([]);
  const [colorLoading, setColorLoading] = useState(false);

  // Attachment upload
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[] }>('/api/options', 'GET');
      if (res.success && res.data) {
        setCompanies(res.data.companies);
        setBrands(res.data.brands);
      }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<CpcCertificate>('/api/quality/cpc', {
    search, status: statusFilter, companyId: companyFilter, brandId: brandFilter,
  });

  // Product search (debounced)
  useEffect(() => {
    if (!productSearch || productSearch.length < 1) {
      setProductResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setProductSearching(true);
      try {
        const res = await apiCall<{ items: Product[] }>(`/api/products?search=${encodeURIComponent(productSearch)}&pageSize=20&status=active`, 'GET');
        if (res.success && res.data) {
          setProductResults(res.data.items || []);
        }
      } catch { /* ignore */ }
      setProductSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [productSearch]);

  // Color options fetch when product selected
  const fetchColors = useCallback(async (productId: string) => {
    setColorLoading(true);
    try {
      const res = await apiCall<{ colors: { color: string }[] }>(`/api/quality/cpc/product-colors?product_id=${productId}`, 'GET');
      if (res.success && res.data) {
        setColorOptions(res.data.colors.map(c => c.color));
      }
    } catch { /* ignore */ }
    setColorLoading(false);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setSelectedProduct(null);
    setProductSearch('');
    setProductResults([]);
    setColorOptions([]);
    setDialogOpen(true);
  };

  const openEdit = (item: CpcCertificate) => {
    setEditing(item);
    setForm({
      product_id: item.product_id,
      color: item.color,
      status: item.status,
      expires_at: item.expires_at || '',
      attachment_url: item.attachment_url || '',
      attachment_name: item.attachment_name || '',
      remark: item.remark || '',
    });
    setSelectedProduct(item.product || null);
    setProductSearch(item.product?.sku || '');
    setColorOptions([]);
    setDialogOpen(true);
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setForm(f => ({ ...f, product_id: product.id, color: '' }));
    setProductSearch(product.sku);
    setProductResults([]);
    fetchColors(product.id);
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: formData, credentials: 'same-origin' });
      const json = await res.json();
      if (json.success && json.data) {
        setForm(f => ({ ...f, attachment_url: json.data.url, attachment_name: file.name }));
      } else {
        alert(json.error || '上传失败');
      }
    } catch {
      alert('上传失败');
    }
    setUploading(false);
  };

  const handleSave = async () => {
    if (!form.product_id) { alert('请选择款式'); return; }
    if (!form.color) { alert('请选择颜色'); return; }
    if (form.status === 'valid' && !form.expires_at) { alert('正常状态必须填写过期时间'); return; }

    setSaving(true);
    const payload = {
      status: form.status,
      expires_at: form.expires_at || null,
      attachment_url: form.attachment_url || null,
      attachment_name: form.attachment_name || null,
      remark: form.remark || null,
      ...(editing ? {} : { product_id: form.product_id, color: form.color }),
    };
    const res = editing
      ? await apiCall(`/api/quality/cpc/${editing.id}`, 'PUT', payload)
      : await apiCall('/api/quality/cpc', 'POST', payload);
    setSaving(false);
    if (res.success) {
      setDialogOpen(false);
      refresh();
    } else {
      alert(res.error);
    }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    const res = await apiCall(`/api/quality/cpc/${deleteItem.id}`, 'DELETE');
    if (res.success) { setDeleteItem(null); refresh(); } else alert(res.error);
  };

  const getStatusBadge = (item: CpcCertificate) => {
    const ds = item.display_status;
    if (ds === 'normal') return <Badge className="bg-green-100 text-green-700 hover:bg-green-100">正常</Badge>;
    if (ds === 'expired') return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">已过期</Badge>;
    return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">申请中</Badge>;
  };

  const getExpiresCell = (item: CpcCertificate) => {
    if (!item.expires_at) return <span className="text-muted-foreground">—</span>;
    const dateStr = item.expires_at.slice(0, 10);
    const days = item.days_to_expire;
    if (days !== null && days !== undefined && days >= 0 && days <= 30) {
      return (
        <span className="text-yellow-600 font-medium" title={`剩余 ${days} 天到期`}>
          {dateStr}
        </span>
      );
    }
    if (days !== null && days !== undefined && days < 0) {
      return <span className="text-red-600">{dateStr}</span>;
    }
    return <span>{dateStr}</span>;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">CPC 资质</h1>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" />
          新增资质
        </Button>
      </div>

      <DataTable
        columns={
          <tr>
            <Th>款式</Th>
            <Th>颜色</Th>
            <Th>状态</Th>
            <Th>过期时间</Th>
            <Th>附件</Th>
            <Th>备注</Th>
            <Th className="text-right">操作</Th>
          </tr>
        }
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索 SKU/品名..."
        filters={
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">全部状态</option>
              <option value="normal">正常</option>
              <option value="expired">已过期</option>
              <option value="applying">申请中</option>
            </select>
            <select
              value={brandFilter}
              onChange={e => setBrandFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">全部品牌</option>
              {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select
              value={companyFilter}
              onChange={e => setCompanyFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">全部公司</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        }
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
      >
        {data.map((item) => {
          const img = item.product?.images?.[0];
          return (
            <tr key={item.id} className="hover:bg-muted/50">
              <Td>
                <div className="flex items-center gap-2">
                  {img ? (
                    <img src={img} alt="" className="h-8 w-8 rounded object-cover shrink-0" />
                  ) : (
                    <div className="h-8 w-8 rounded bg-muted shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate max-w-[180px]" title={item.product?.name || ''}>
                      {item.product?.sku || '—'}
                    </div>
                    <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                      {item.product?.name || ''}
                    </div>
                  </div>
                </div>
              </Td>
              <Td>{item.color}</Td>
              <Td>{getStatusBadge(item)}</Td>
              <Td>{getExpiresCell(item)}</Td>
              <Td>
                {item.attachment_url ? (
                  <a
                    href={item.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    {item.attachment_name || '附件'}
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </Td>
              <Td>
                {item.remark ? (
                  <span className="text-sm text-muted-foreground truncate max-w-[120px] block" title={item.remark}>
                    {item.remark}
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteItem(item)}>
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </Td>
            </tr>
          );
        })}
      </DataTable>

      {/* New/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑 CPC 资质' : '新增 CPC 资质'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Product search */}
            <div className="space-y-1.5">
              <Label>款式 <span className="text-destructive">*</span></Label>
              {editing ? (
                <div className="text-sm text-muted-foreground px-3 py-2 rounded-md bg-muted">
                  {selectedProduct?.sku} — {selectedProduct?.name}（不可修改）
                </div>
              ) : (
                <div className="relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={productSearch}
                      onChange={e => { setProductSearch(e.target.value); setSelectedProduct(null); }}
                      placeholder="搜索款式 SKU 或名称..."
                      className="pl-9"
                    />
                    {productSearching && (
                      <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />
                    )}
                  </div>
                  {selectedProduct && (
                    <div className="mt-1 text-xs text-muted-foreground px-1">
                      已选：{selectedProduct.sku} — {selectedProduct.name}
                    </div>
                  )}
                  {productResults.length > 0 && !selectedProduct && (
                    <div className="absolute z-50 mt-1 w-full rounded-md border bg-background shadow-md max-h-60 overflow-y-auto">
                      {productResults.map(p => (
                        <button
                          key={p.id}
                          onClick={() => handleSelectProduct(p)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                        >
                          {p.images?.[0] ? (
                            <img src={p.images[0]} alt="" className="h-6 w-6 rounded object-cover" />
                          ) : (
                            <div className="h-6 w-6 rounded bg-muted" />
                          )}
                          <span className="font-medium">{p.sku}</span>
                          <span className="text-muted-foreground truncate">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Color select */}
            <div className="space-y-1.5">
              <Label>颜色 <span className="text-destructive">*</span></Label>
              {editing ? (
                <div className="text-sm text-muted-foreground px-3 py-2 rounded-md bg-muted">
                  {form.color}（不可修改）
                </div>
              ) : colorLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> 加载颜色...
                </div>
              ) : !form.product_id ? (
                <select disabled className="h-9 w-full rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
                  <option>请先选择款式</option>
                </select>
              ) : colorOptions.length === 0 ? (
                <div className="text-sm text-yellow-600 px-3 py-2 rounded-md bg-yellow-50">
                  该产品规格未维护颜色属性，请先在数据中台完善
                </div>
              ) : (
                <select
                  value={form.color}
                  onChange={e => setForm(f => ({ ...f, color: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">请选择颜色</option>
                  {colorOptions.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <Label>状态 <span className="text-destructive">*</span></Label>
              <RadioGroup
                value={form.status}
                onValueChange={(v: string) => setForm(f => ({ ...f, status: v as 'applying' | 'valid' }))}
                className="flex items-center gap-6"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="applying" id="st-applying" />
                  <Label htmlFor="st-applying" className="font-normal cursor-pointer">申请中</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="valid" id="st-valid" />
                  <Label htmlFor="st-valid" className="font-normal cursor-pointer">正常</Label>
                </div>
              </RadioGroup>
            </div>

            {/* Expires at */}
            {form.status === 'valid' && (
              <div className="space-y-1.5">
                <Label>过期时间 <span className="text-destructive">*</span></Label>
                <Input
                  type="date"
                  value={form.expires_at}
                  onChange={e => setForm(f => ({ ...f, expires_at: e.target.value }))}
                  min={new Date().toISOString().slice(0, 10)}
                />
              </div>
            )}

            {/* Attachment */}
            <div className="space-y-1.5">
              <Label>附件（资质证书）</Label>
              {form.attachment_url ? (
                <div className="flex items-center gap-2 rounded-md border px-3 py-2">
                  <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                  <a href={form.attachment_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline truncate flex-1">
                    {form.attachment_name || '附件'}
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setForm(f => ({ ...f, attachment_url: '', attachment_name: '' }))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer">
                    <span className="inline-flex h-9 items-center rounded-md border border-input bg-background px-4 text-sm hover:bg-accent">
                      {uploading ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                          上传中...
                        </>
                      ) : (
                        '上传证书'
                      )}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(f);
                      }}
                      disabled={uploading}
                    />
                  </label>
                  <span className="text-xs text-muted-foreground">支持 PDF/JPG/PNG，最大 10MB</span>
                </div>
              )}
            </div>

            {/* Remark */}
            <div className="space-y-1.5">
              <Label>备注</Label>
              <Textarea
                value={form.remark}
                onChange={e => setForm(f => ({ ...f, remark: e.target.value }))}
                rows={2}
                placeholder="选填"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteItem} onOpenChange={(open: boolean) => { if (!open) setDeleteItem(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除「{deleteItem?.product?.sku || ''} · {deleteItem?.color}」的 CPC 资质记录吗？此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
