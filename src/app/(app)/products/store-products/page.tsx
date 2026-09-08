'use client';

import { useState, useEffect, useCallback, Fragment } from 'react';
import { Pencil, Trash2, Link2, ChevronDown, ChevronRight, Upload, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { StoreProduct, Store, Product, ProductVariant } from '@/lib/types';

const statusLabels: Record<string, { text: string; color: string }> = {
  pending: { text: '待上架', color: 'bg-gray-100 text-gray-500' },
  listed: { text: '已上架', color: 'bg-emerald-100 text-emerald-700' },
  unlisted: { text: '已下架', color: 'bg-amber-100 text-amber-700' },
  error: { text: '异常', color: 'bg-red-100 text-red-700' },
};

interface VariantRow {
  product_variant_id: string;
  shop_sku?: string;
  sale_price?: string;
  original_price?: string;
  status: string;
  product_variant?: ProductVariant;
}

export default function StoreProductsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [storeFilter, setStoreFilter] = useState<string[]>([]);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [editItem, setEditItem] = useState<StoreProduct | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stores, setStores] = useState<Store[]>([]);

  // Listing dialog state
  const [listDialogOpen, setListDialogOpen] = useState(false);
  const [listStep, setListStep] = useState<'store' | 'product' | 'variants'>('store');
  const [listStoreId, setListStoreId] = useState('');
  const [listProductSearch, setListProductSearch] = useState('');
  const [listProducts, setListProducts] = useState<Product[]>([]);
  const [listSelectedProduct, setListSelectedProduct] = useState<Product | null>(null);
  const [listVariants, setListVariants] = useState<ProductVariant[]>([]);
  const [listVariantForms, setListVariantForms] = useState<Record<string, { selected: boolean; shop_sku: string; sale_price: string; original_price: string }>>({});
  const [batchSalePrice, setBatchSalePrice] = useState('');
  const [batchOriginalPrice, setBatchOriginalPrice] = useState('');

  // Edit dialog variant state
  const [editVariants, setEditVariants] = useState<VariantRow[]>([]);
  const [editForm, setEditForm] = useState({ listing_title: '', listing_url: '', status: 'pending' });

  const storeIdsParam = storeFilter.length > 0 ? storeFilter.join(',') : undefined;
  const listStoreCurrency = stores.find((s) => s.id === listStoreId)?.currency || 'USD';

  const { data, total, loading, page, setPage, refresh } = useApiList<StoreProduct>('/api/store-products', {
    search, status: statusFilter, storeIds: storeIdsParam,
  });

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ stores: Store[] }>('/api/options', 'GET');
      if (res.success && res.data) setStores(res.data.stores || []);
    })();
  }, []);

  const toggleRow = (id: string) => {
    setExpandedRows((s) => {
      const ns = new Set(s);
      ns.has(id) ? ns.delete(id) : ns.add(id);
      return ns;
    });
  };

  const toggleStoreFilter = (id: string) => {
    setStoreFilter((s) => {
      const ns = [...s];
      ns.includes(id) ? ns.splice(ns.indexOf(id), 1) : ns.push(id);
      return ns;
    });
    setPage(1);
  };

  // === Listing Dialog ===
  const openListDialog = () => {
    setListDialogOpen(true);
    setListStep('store');
    setListStoreId('');
    setListSelectedProduct(null);
    setListProducts([]);
    setListVariants([]);
    setListVariantForms({});
    setListProductSearch('');
    setBatchSalePrice('');
    setBatchOriginalPrice('');
  };

  const searchProducts = useCallback(async () => {
    if (!listProductSearch.trim()) return;
    const res = await apiCall<{ items: Product[] }>(`/api/products?search=${encodeURIComponent(listProductSearch)}&pageSize=50&status=active`, 'GET');
    if (res.success && res.data) setListProducts(res.data.items);
  }, [listProductSearch]);

  const selectProduct = async (product: Product) => {
    setListSelectedProduct(product);
    setListStep('variants');
    const res = await apiCall<ProductVariant[]>(`/api/store-products/product-variants?productId=${product.id}`, 'GET');
    if (res.success && res.data) {
      setListVariants(res.data);
      const forms: Record<string, { selected: boolean; shop_sku: string; sale_price: string; original_price: string }> = {};
      res.data.forEach((v) => {
        forms[v.id] = { selected: true, shop_sku: '', sale_price: '', original_price: '' };
      });
      setListVariantForms(forms);
    }
  };

  const toggleVariant = (variantId: string) => {
    setListVariantForms((s) => ({
      ...s,
      [variantId]: { ...s[variantId], selected: !s[variantId]?.selected },
    }));
  };

  const updateVariantField = (variantId: string, field: 'shop_sku' | 'sale_price' | 'original_price', value: string) => {
    setListVariantForms((s) => ({
      ...s,
      [variantId]: { ...s[variantId], [field]: value },
    }));
  };

  const applyBatchPrice = (field: 'sale_price' | 'original_price', value: string) => {
    if (!value) return;
    setListVariantForms((s) => {
      const ns = { ...s };
      for (const key of Object.keys(ns)) {
        ns[key] = { ...ns[key], [field]: value };
      }
      return ns;
    });
  };

  const handleListSubmit = async () => {
    if (!listStoreId || !listSelectedProduct) return;
    const selectedVariants = Object.entries(listVariantForms)
      .filter(([, form]) => form.selected)
      .map(([variantId, form]) => ({
        product_variant_id: variantId,
        shop_sku: form.shop_sku,
        sale_price: form.sale_price,
        original_price: form.original_price,
        status: 'pending' as const,
      }));

    if (selectedVariants.length === 0) {
      alert('请至少选择一个规格');
      return;
    }

    setSaving(true);
    const res = await apiCall('/api/store-products', 'POST', {
      store_id: listStoreId,
      product_id: listSelectedProduct.id,
      variants: selectedVariants,
    });
    setSaving(false);
    if (res.success) {
      setListDialogOpen(false);
      refresh();
    } else {
      alert(res.error);
    }
  };

  // === Edit Dialog ===
  const openEdit = async (sp: StoreProduct) => {
    // Fetch full detail
    const res = await apiCall<StoreProduct>(`/api/store-products/${sp.id}`, 'GET');
    if (res.success && res.data) {
      const detail = res.data;
      setEditItem(detail);
      setEditForm({
        listing_title: detail.listing_title || '',
        listing_url: detail.listing_url || '',
        status: detail.status,
      });
      const variants: VariantRow[] = (detail.shop_product_variants || []).map((v) => ({
        product_variant_id: v.product_variant_id,
        shop_sku: v.shop_sku || '',
        sale_price: v.sale_price || '',
        original_price: v.original_price || '',
        status: v.status,
        product_variant: v.product_variant,
      }));
      setEditVariants(variants);
    }
  };

  const handleSave = async () => {
    if (!editItem) return;
    setSaving(true);
    const res = await apiCall(`/api/store-products/${editItem.id}`, 'PUT', {
      ...editForm,
      variants: editVariants.map((v) => ({
        product_variant_id: v.product_variant_id,
        shop_sku: v.shop_sku,
        sale_price: v.sale_price,
        original_price: v.original_price,
        status: v.status,
      })),
    });
    setSaving(false);
    if (res.success) { setEditItem(null); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/store-products/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">店铺产品管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理店铺上架的产品及规格定价</p>
        </div>
        <Button onClick={openListDialog}><Upload className="h-4 w-4 mr-1" />上架产品</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索产品名称、SKU..."
        filters={
          <>
            <div className="flex items-center gap-2">
              {stores.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1 text-xs hover:bg-muted/50">
                  <Checkbox checked={storeFilter.includes(s.id)} onCheckedChange={() => toggleStoreFilter(s.id)} />
                  <span>{s.name}</span>
                </label>
              ))}
              {storeFilter.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => { setStoreFilter([]); setPage(1); }}>清除</Button>
              )}
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">全部状态</option>
              <option value="pending">待上架</option>
              <option value="listed">已上架</option>
              <option value="unlisted">已下架</option>
              <option value="error">异常</option>
            </select>
          </>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<>
          <Th className="w-8"></Th>
          <Th>店铺</Th><Th>产品</Th><Th>规格数</Th><Th>售价范围</Th><Th>状态</Th><Th className="text-right">操作</Th>
        </>}
      >
        {data.map((sp) => {
          const variants = sp.shop_product_variants || [];
          const listedCount = variants.filter((v) => v.status === 'listed').length;
          const isExpanded = expandedRows.has(sp.id);
          return (
            <Fragment key={sp.id}>
              <tr className="border-b border-border hover:bg-muted/30 transition-colors">
                <Td>
                  {variants.length > 0 && (
                    <button onClick={() => toggleRow(sp.id)} className="text-muted-foreground hover:text-foreground">
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  )}
                </Td>
                <Td className="text-sm">{sp.store?.name || '-'}</Td>
                <Td className="font-medium text-sm"><Link2 className="inline mr-1 h-3 w-3 text-muted-foreground" />{sp.product?.sku || '-'} {sp.product?.name || ''}</Td>
                <Td className="text-sm">
                  {variants.length > 0 ? (
                    <span className="font-mono">{listedCount}/{variants.length}</span>
                  ) : '-'}
                </Td>
                <Td className="font-mono text-sm">{sp.price_range || '-'}</Td>
                <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[sp.status]?.color}`}>{statusLabels[sp.status]?.text}</span></Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {sp.isEditable !== false && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(sp)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => setDeleteId(sp.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </>
                    )}
                  </div>
                </Td>
              </tr>
              {isExpanded && variants.length > 0 && (
                <tr className="bg-muted/20">
                  <td></td>
                  <td colSpan={6}>
                    <div className="space-y-1 py-1">
                      {variants.map((v) => (
                        <div key={v.id} className="flex items-center gap-4 rounded border border-border/50 bg-background px-3 py-1.5 text-xs">
                          <span className="font-mono font-medium">{v.product_variant?.sku || '-'}</span>
                          <span className="text-muted-foreground">{v.product_variant?.name || '-'}</span>
                          {v.shop_sku && <span className="text-muted-foreground">店铺SKU: {v.shop_sku}</span>}
                          <span className="font-mono">{v.sale_price ? `${sp.currency} ${v.sale_price}` : '-'}</span>
                          {v.original_price && <span className="text-muted-foreground line-through">{sp.currency} {v.original_price}</span>}
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${statusLabels[v.status]?.color}`}>{statusLabels[v.status]?.text}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </DataTable>

      {/* Listing Dialog */}
      <Dialog open={listDialogOpen} onOpenChange={(v) => !v && setListDialogOpen(false)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>上架产品</DialogTitle>
          </DialogHeader>
          {listStep === 'store' && (
            <div className="space-y-3 py-2">
              <Label>选择店铺</Label>
              <div className="max-h-64 space-y-1 overflow-auto rounded-lg border p-2">
                {stores.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 hover:bg-muted/50">
                    <Checkbox checked={listStoreId === s.id} onCheckedChange={() => setListStoreId(s.id)} />
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{s.company?.name || ''}</span>
                    <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{s.currency || 'USD'}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {listStep === 'store' && (
            <DialogFooter>
              <Button variant="outline" onClick={() => setListDialogOpen(false)}>取消</Button>
              <Button disabled={!listStoreId} onClick={() => setListStep('product')}>下一步</Button>
            </DialogFooter>
          )}
          {listStep === 'product' && (
            <div className="space-y-3 py-2">
              <Label>搜索选择产品</Label>
              <div className="flex gap-2">
                <Input
                  value={listProductSearch}
                  onChange={(e) => setListProductSearch(e.target.value)}
                  placeholder="输入产品名称或 SKU..."
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchProducts(); } }}
                />
                <Button variant="outline" onClick={searchProducts}>搜索</Button>
              </div>
              <div className="max-h-64 space-y-1 overflow-auto rounded-lg border p-2">
                {listProducts.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">请搜索产品</div>
                ) : listProducts.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 hover:bg-muted/50">
                    <Checkbox checked={listSelectedProduct?.id === p.id} onCheckedChange={() => selectProduct(p)} />
                    <span className="font-mono text-xs text-muted-foreground">{p.sku}</span>
                    <span className="text-sm font-medium">{p.name}</span>
                    {p.category && <span className="text-xs text-muted-foreground">{p.category}</span>}
                  </label>
                ))}
              </div>
            </div>
          )}
          {listStep === 'product' && (
            <DialogFooter>
              <Button variant="outline" onClick={() => setListStep('store')}>上一步</Button>
            </DialogFooter>
          )}
          {listStep === 'variants' && listSelectedProduct && (
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-2 text-sm">
                <Package className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{listSelectedProduct.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{listSelectedProduct.sku}</span>
              </div>
              <Label>选择规格并填写定价 <span className="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">店铺币种: {listStoreCurrency}</span></Label>
              {listVariants.length === 0 ? (
                <div className="py-4 text-center text-sm text-muted-foreground">该产品暂无规格数据</div>
              ) : (
                <>
                  {/* Batch fill */}
                  <div className="flex items-end gap-2 rounded-lg bg-muted/50 p-2">
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs">批量填充售价 ({listStoreCurrency})</Label>
                      <Input value={batchSalePrice} onChange={(e) => setBatchSalePrice(e.target.value)} type="number" placeholder="0.00" className="h-8" />
                    </div>
                    <Button variant="outline" size="sm" onClick={() => applyBatchPrice('sale_price', batchSalePrice)}>填充</Button>
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs">批量填充原价 ({listStoreCurrency})</Label>
                      <Input value={batchOriginalPrice} onChange={(e) => setBatchOriginalPrice(e.target.value)} type="number" placeholder="0.00" className="h-8" />
                    </div>
                    <Button variant="outline" size="sm" onClick={() => applyBatchPrice('original_price', batchOriginalPrice)}>填充</Button>
                  </div>
                  {/* Variant list */}
                  <div className="max-h-64 space-y-1 overflow-auto rounded-lg border p-2">
                    {listVariants.map((v) => {
                      const form = listVariantForms[v.id] || { selected: true, shop_sku: '', sale_price: '', original_price: '' };
                      return (
                        <div key={v.id} className={`rounded border px-3 py-2 ${form.selected ? 'border-primary/30 bg-primary/5' : 'border-border opacity-60'}`}>
                          <div className="flex items-center gap-2">
                            <Checkbox checked={form.selected} onCheckedChange={() => toggleVariant(v.id)} />
                            <span className="font-mono text-xs font-medium">{v.sku}</span>
                            <span className="text-sm">{v.name || '-'}</span>
                          </div>
                          {form.selected && (
                            <div className="mt-2 grid grid-cols-3 gap-2 pl-6">
                              <Input value={form.shop_sku} onChange={(e) => updateVariantField(v.id, 'shop_sku', e.target.value)} placeholder="店铺SKU" className="h-8 text-xs" />
                              <div className="flex items-center gap-1">
                                <Input value={form.sale_price} onChange={(e) => updateVariantField(v.id, 'sale_price', e.target.value)} type="number" placeholder="售价" className="h-8 text-xs" />
                                <span className="shrink-0 font-mono text-xs text-muted-foreground">{listStoreCurrency}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <Input value={form.original_price} onChange={(e) => updateVariantField(v.id, 'original_price', e.target.value)} type="number" placeholder="原价" className="h-8 text-xs" />
                                <span className="shrink-0 font-mono text-xs text-muted-foreground">{listStoreCurrency}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
          {listStep === 'variants' && (
            <DialogFooter>
              <Button variant="outline" onClick={() => setListStep('product')}>上一步</Button>
              <Button onClick={handleListSubmit} disabled={saving || listVariants.length === 0}>
                {saving ? '提交中...' : '确认上架'}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editItem} onOpenChange={(v) => !v && setEditItem(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>编辑店铺产品</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-1.5">
                <Label>上架标题</Label>
                <Input value={editForm.listing_title} onChange={(e) => setEditForm({ ...editForm, listing_title: e.target.value })} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>Listing URL</Label>
                <Input value={editForm.listing_url} onChange={(e) => setEditForm({ ...editForm, listing_url: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>状态</Label>
                <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="pending">待上架</option>
                  <option value="listed">已上架</option>
                  <option value="unlisted">已下架</option>
                  <option value="error">异常</option>
                </select>
              </div>
            </div>
            {/* Variant management */}
            <div className="space-y-2">
              <Label>规格定价 {editItem && <span className="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">店铺币种: {editItem.currency || 'USD'}</span>}</Label>
              <div className="max-h-64 space-y-1 overflow-auto rounded-lg border p-2">
                {editVariants.map((v, idx) => (
                  <div key={idx} className="rounded border border-border/50 bg-background px-3 py-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-medium">{v.product_variant?.sku || '-'}</span>
                      <span className="text-muted-foreground">{v.product_variant?.name || '-'}</span>
                      <select
                        value={v.status}
                        onChange={(e) => {
                          const ns = [...editVariants];
                          ns[idx] = { ...ns[idx], status: e.target.value };
                          setEditVariants(ns);
                        }}
                        className="ml-auto h-7 rounded border border-input bg-background px-2 text-xs"
                      >
                        <option value="pending">待上架</option>
                        <option value="listed">已上架</option>
                        <option value="unlisted">已下架</option>
                      </select>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <Input value={v.shop_sku || ''} onChange={(e) => { const ns = [...editVariants]; ns[idx] = { ...ns[idx], shop_sku: e.target.value }; setEditVariants(ns); }} placeholder="店铺SKU" className="h-8 text-xs" />
                      <div className="flex items-center gap-1">
                        <Input value={v.sale_price || ''} onChange={(e) => { const ns = [...editVariants]; ns[idx] = { ...ns[idx], sale_price: e.target.value }; setEditVariants(ns); }} type="number" placeholder="售价" className="h-8 text-xs" />
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{editItem?.currency || 'USD'}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Input value={v.original_price || ''} onChange={(e) => { const ns = [...editVariants]; ns[idx] = { ...ns[idx], original_price: e.target.value }; setEditVariants(ns); }} type="number" placeholder="原价" className="h-8 text-xs" />
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{editItem?.currency || 'USD'}</span>
                      </div>
                    </div>
                  </div>
                ))}
                {editVariants.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">暂无规格</div>}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>取消</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? '保存中...' : '保存'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除此店铺产品关联吗？关联的规格定价也会一并删除。</AlertDialogDescription>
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
