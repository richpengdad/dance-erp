'use client';

import { useState, useEffect, useCallback, Fragment } from 'react';
import { Pencil, Trash2, Link2, ChevronDown, ChevronRight, Upload, Package, Download, FileSpreadsheet, AlertTriangle, Box, HelpCircle, TrendingUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { StoreProduct, Store, Product, ProductVariant } from '@/lib/types';
import * as XLSX from 'xlsx';

const statusLabels: Record<string, { text: string; color: string }> = {
  pending: { text: '待上架', color: 'bg-gray-100 text-gray-500' },
  listed: { text: '已上架', color: 'bg-emerald-100 text-emerald-700' },
  unlisted: { text: '已下架', color: 'bg-amber-100 text-amber-700' },
  error: { text: '异常', color: 'bg-red-100 text-red-700' },
};

const salesLevels = ['爆款', '热销', '平销', '低销', '滞销', '清仓'];
const salesLevelStyles: Record<string, string> = {
  '爆款': 'bg-red-100 text-red-700 border-red-200',
  '热销': 'bg-orange-100 text-orange-700 border-orange-200',
  '平销': 'bg-blue-100 text-blue-700 border-blue-200',
  '低销': 'bg-gray-100 text-gray-600 border-gray-200',
  '滞销': 'bg-yellow-100 text-yellow-700 border-yellow-200',
  '清仓': 'bg-purple-100 text-purple-700 border-purple-200',
};

function SalesLevelBadge({ level }: { level: string }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${salesLevelStyles[level] || salesLevelStyles['平销']}`}>{level}</span>;
}

interface JstPreviewData {
  storeName: string;
  jstShopId: string;
  currentLinkMode: string;
  totalSpus: number;
  totalSkus: number;
  matchedSpus: number;
  unmatchedSpus: number;
  matchedSkus: number;
  unmatchedSkus: number;
  unmatchedSpuList: Array<{ spu: string; name: string; skuCount: number }>;
  unmatchedSkuList: Array<{ sku: string; shopSku: string; spu: string; name: string; propertiesValue: string }>;
  dryRun: boolean;
}

interface JstResultData {
  storeName: string;
  jstShopId: string;
  totalSpus: number;
  totalSkus: number;
  matchedSpus: number;
  unmatchedSpus: number;
  matchedSkus: number;
  unmatchedSkus: number;
  unmatchedSpuList: Array<{ spu: string; name: string; skuCount: number }>;
  unmatchedSkuList: Array<{ sku: string; shopSku: string; spu: string; name: string; propertiesValue: string }>;
  createdSpus: number;
  createdSkus: number;
  syncedAt: string;
  dryRun: boolean;
}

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

  // Import dialog state
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importStoreId, setImportStoreId] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    storeName: string;
    productCount: number;
    variantCount: number;
    unmatchedCount: number;
    duplicateCount: number;
    unmatchedRows: { rowIndex: number; shopSku: string; midSku: string; reason: string }[];
  } | null>(null);
  const [showUnmatched, setShowUnmatched] = useState(false);

  // Clear dialog state
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearStoreId, setClearStoreId] = useState('');
  const [clearPreview, setClearPreview] = useState<{ storeName: string; productCount: number; variantCount: number } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // Package box dialog state
  const [pkgDialogOpen, setPkgDialogOpen] = useState(false);
  const [pkgEditId, setPkgEditId] = useState<string | null>(null);
  const [pkgBoxId, setPkgBoxId] = useState('');
  const [packageBoxes, setPackageBoxes] = useState<Array<{ id: string; name: string }>>([]);
  const [pkgSaving, setPkgSaving] = useState(false);

  // Batch package box dialog state
  const [batchPkgOpen, setBatchPkgOpen] = useState(false);
  const [batchPkgStoreIds, setBatchPkgStoreIds] = useState<string[]>([]);
  const [batchPkgCategories, setBatchPkgCategories] = useState<string[]>([]);
  const [batchPkgBoxId, setBatchPkgBoxId] = useState('');
  const [batchPkgSaving, setBatchPkgSaving] = useState(false);

  // Sales Level state
  const [salesLevelOpen, setSalesLevelOpen] = useState(false);
  const [salesLevelTarget, setSalesLevelTarget] = useState<{ productId: string; productName: string } | null>(null);
  const [salesLevelValue, setSalesLevelValue] = useState('平销');
  const [salesLevelScope, setSalesLevelScope] = useState<'product' | 'variant'>('product');
  const [batchSalesLevelOpen, setBatchSalesLevelOpen] = useState(false);
  const [batchSalesLevelStoreIds, setBatchSalesLevelStoreIds] = useState<string[]>([]);
  const [batchSalesLevelCategories, setBatchSalesLevelCategories] = useState<string[]>([]);
  const [batchSalesLevelValue, setBatchSalesLevelValue] = useState('平销');
  const [batchSalesLevelSaving, setBatchSalesLevelSaving] = useState(false);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);

  // JST (聚水潭) sync state
  const [jstDialogOpen, setJstDialogOpen] = useState(false);
  const [jstStoreId, setJstStoreId] = useState('');
  const [jstPreviewing, setJstPreviewing] = useState(false);
  const [jstSyncing, setJstSyncing] = useState(false);
  const [jstPreview, setJstPreview] = useState<JstPreviewData | null>(null);
  const [jstResult, setJstResult] = useState<JstResultData | null>(null);
  const [jstError, setJstError] = useState('');
  const [unmatchedSkuDialogOpen, setUnmatchedSkuDialogOpen] = useState(false);
  const [unmatchedSkuList, setUnmatchedSkuList] = useState<Array<{ sku: string; shopSku: string; spu: string; name: string; propertiesValue: string }>>([]);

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

  // Load package boxes and categories
  useEffect(() => {
    (async () => {
      const res = await apiCall<{ items: Array<{ id: string; name: string }> }>(`/api/package-boxes?active=true&pageSize=200`, 'GET');
      if (res.success && res.data) setPackageBoxes(res.data.items || []);
      // Load distinct product categories
      const catRes = await apiCall<{ items: Array<{ category: string | null }> }>(`/api/products?pageSize=500`, 'GET');
      if (catRes.success && catRes.data) {
        const cats = (catRes.data.items || [])
          .map((p) => p.category)
          .filter((c): c is string => !!c && c.trim() !== '');
        setAvailableCategories([...new Set(cats)].sort());
      }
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

  // === Import ===
  const openImportDialog = () => {
    setImportDialogOpen(true);
    setImportStoreId('');
    setImportFile(null);
    setImportResult(null);
    setShowUnmatched(false);
  };

  const downloadImportTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['销售平台SKU', '数据中台SKU', '销售价'],
      ['k11-001', 'BL-LEO-BLK-S', '12.99'],
      ['k11-002', 'BL-LEO-BLK-M', ''],
    ]);
    ws['!cols'] = [{ wch: 20 }, { wch: 20 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '导入模板');
    XLSX.writeFile(wb, 'store_product_import_template.xlsx');
  };

  const downloadFailedRecords = () => {
    if (!importResult?.unmatchedRows?.length) return;
    const ws = XLSX.utils.json_to_sheet(importResult.unmatchedRows.map(r => ({
      'Excel行号': `第${r.rowIndex}行`,
      '店铺SKU': r.shopSku,
      '中台SKU': r.midSku,
      '失败原因': r.reason,
    })));
    ws['!cols'] = [{ wch: 12 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '未匹配记录');
    XLSX.writeFile(wb, `import_failed_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`);
  };

  const handleImport = async () => {
    if (!importStoreId) { alert('请选择店铺'); return; }
    if (!importFile) { alert('请上传 Excel 文件'); return; }
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('shopId', importStoreId);
      formData.append('file', importFile);
      const res = await fetch('/api/store-products/import', { method: 'POST', body: formData, credentials: 'same-origin' });
      const json = await res.json();
      if (json.success) {
        setImportResult(json.data);
        refresh();
      } else {
        alert(json.error || '导入失败');
      }
    } catch {
      alert('导入失败，请检查网络或文件格式');
    }
    setImporting(false);
  };

  // === Package Box Config ===
  const openPkgDialog = (sp: StoreProduct) => {
    setPkgEditId(sp.id);
    setPkgBoxId(sp.package_box_id || '');
    setPkgDialogOpen(true);
  };

  const handleSavePkg = async () => {
    if (!pkgEditId) return;
    setPkgSaving(true);
    const res = await apiCall(`/api/store-products/${pkgEditId}`, 'PUT', { package_box_id: pkgBoxId || null });
    setPkgSaving(false);
    if (res.success) {
      setPkgDialogOpen(false);
      refresh();
    } else {
      alert(res.error || '保存失败');
    }
  };

  const openBatchPkgDialog = () => {
    setBatchPkgOpen(true);
    setBatchPkgStoreIds([]);
    setBatchPkgCategories([]);
    setBatchPkgBoxId('');
  };

  const toggleBatchPkgStore = (id: string) => {
    setBatchPkgStoreIds((s) => {
      const ns = [...s];
      ns.includes(id) ? ns.splice(ns.indexOf(id), 1) : ns.push(id);
      return ns;
    });
  };

  const toggleBatchPkgCategory = (cat: string) => {
    setBatchPkgCategories((s) => {
      const ns = [...s];
      ns.includes(cat) ? ns.splice(ns.indexOf(cat), 1) : ns.push(cat);
      return ns;
    });
  };

  const handleBatchSavePkg = async () => {
    if (batchPkgStoreIds.length === 0) { alert('请选择至少一个店铺'); return; }
    if (!batchPkgBoxId) { alert('请选择包装盒'); return; }
    setBatchPkgSaving(true);
    const res = await apiCall<{ updated: number; message?: string }>('/api/store-products/batch/package-box', 'PUT', {
      store_ids: batchPkgStoreIds,
      categories: batchPkgCategories,
      package_box_id: batchPkgBoxId,
    });
    setBatchPkgSaving(false);
    if (res.success) {
      setBatchPkgOpen(false);
      refresh();
      alert(res.data?.message || `已更新 ${res.data?.updated || 0} 个店铺产品`);
    } else {
      alert(res.error || '批量设置失败');
    }
  };

  // === Batch Clear ===
  const openClearDialog = () => {
    setClearDialogOpen(true);
    setClearStoreId('');
    setClearPreview(null);
  };

  // Sales level handlers
  const openSalesLevelDialog = (sp: StoreProduct) => {
    setSalesLevelTarget({ productId: sp.id, productName: sp.product?.name || '' });
    setSalesLevelValue(sp.sales_level || '平销');
    setSalesLevelScope('product');
    setSalesLevelOpen(true);
  };

  const openBatchSalesLevelDialog = () => {
    setBatchSalesLevelStoreIds([]);
    setBatchSalesLevelCategories([]);
    setBatchSalesLevelValue('平销');
    setBatchSalesLevelOpen(true);
  };

  const handleVariantSalesLevelChange = async (variantId: string, level: string) => {
    try {
      const res = await apiCall(`/api/store-products/batch/sales-level`, 'PUT', {
        variant_ids: [variantId],
        sales_level: level,
      });
      if (res.success) {
        refresh();
      } else {
        alert(res.error || '销售等级更新失败');
      }
    } catch (e) { alert('销售等级更新失败: ' + (e instanceof Error ? e.message : String(e))); }
  };

  const handleSaveSalesLevel = async () => {
    if (!salesLevelTarget) return;
    try {
      const res = await apiCall(`/api/store-products/batch/sales-level`, 'PUT', {
        product_ids: [salesLevelTarget.productId],
        sales_level: salesLevelValue,
      });
      if (res.success) {
        setSalesLevelOpen(false);
        refresh();
      } else {
        const errMsg = typeof res.error === 'string' ? res.error : JSON.stringify(res.error);
        alert(errMsg || '更新失败');
      }
    } catch (e) { alert('更新失败: ' + (e instanceof Error ? e.message : String(e))); }
  };

  const handleBatchSaveSalesLevel = async () => {
    if (batchSalesLevelStoreIds.length === 0) { alert('请选择至少一个店铺'); return; }
    setBatchSalesLevelSaving(true);
    try {
      const res = await apiCall<{ items: StoreProduct[] }>('/api/store-products', 'GET', {
        page: 1, pageSize: 500,
        store_id: batchSalesLevelStoreIds.join(','),
        category: batchSalesLevelCategories.join(','),
      });
      if (!res.success || !res.data?.items?.length) {
        alert('未找到匹配的店铺产品');
        setBatchSalesLevelSaving(false);
        return;
      }
      const productIds = res.data.items.map((sp) => sp.id);
      const res2 = await apiCall('/api/store-products/batch/sales-level', 'PUT', {
        product_ids: productIds,
        sales_level: batchSalesLevelValue,
      });
      if (res2.success) {
        alert('销售等级更新成功');
        setBatchSalesLevelOpen(false);
        refresh();
      } else {
        alert(res2.error || '更新失败');
      }
    } catch { alert('更新失败'); }
    setBatchSalesLevelSaving(false);
  };

  const handleClearStoreChange = async (storeId: string) => {
    setClearStoreId(storeId);
    if (storeId) {
      const res = await apiCall<{ storeName: string; productCount: number; variantCount: number }>(`/api/store-products/clear?shopId=${storeId}`, 'GET');
      if (res.success && res.data) setClearPreview(res.data);
      else setClearPreview(null);
    } else {
      setClearPreview(null);
    }
  };

  const handleClear = async () => {
    if (!clearStoreId) { alert('请选择店铺'); return; }
    setClearing(true);
    try {
      const res = await apiCall<{ storeName: string; clearedProducts: number; clearedVariants: number }>(`/api/store-products/clear`, 'POST', { shopId: clearStoreId });
      if (res.success) {
        setClearConfirmOpen(false);
        setClearDialogOpen(false);
        const d = res.data;
        alert(`清除完成：已删除 ${d?.clearedProducts || 0} 款产品关联、${d?.clearedVariants || 0} 个规格关联`);
        refresh();
      } else {
        alert(res.error || '清除失败');
      }
    } catch {
      alert('清除失败，请重试');
    }
    setClearing(false);
  };

  // === JST (聚水潭) Sync ===
  const jstStores = stores.filter((s) => s.jst_shop_id);
  const selectedJstStore = stores.find((s) => s.id === jstStoreId);

  const openJstDialog = () => {
    setJstDialogOpen(true);
    setJstStoreId('');
    setJstPreview(null);
    setJstResult(null);
    setJstError('');
  };

  const handleJstPreview = async () => {
    if (!jstStoreId) { setJstError('请选择店铺'); return; }
    setJstPreviewing(true);
    setJstError('');
    setJstPreview(null);
    try {
      const res = await apiCall<JstPreviewData>(`/api/stores/${jstStoreId}/jst-sync`, 'POST', { dryRun: true });
      if (res.success && res.data) {
        setJstPreview(res.data);
      } else {
        setJstError(res.error || '预览失败');
      }
    } catch {
      setJstError('预览失败，请检查网络和配置');
    }
    setJstPreviewing(false);
  };

  const handleJstSync = async () => {
    if (!jstStoreId) return;
    setJstSyncing(true);
    setJstError('');
    try {
      const res = await apiCall<JstResultData>(`/api/stores/${jstStoreId}/jst-sync`, 'POST', { dryRun: false });
      if (res.success && res.data) {
        setJstResult(res.data);
        setJstPreview(null);
        refresh();
      } else {
        setJstError(res.error || '同步失败');
      }
    } catch {
      setJstError('同步失败，请重试');
    }
    setJstSyncing(false);
  };

  const handleJstUnlink = async (storeId: string) => {
    if (!confirm('确定要解除该店铺的聚水潭关联吗？解除后切换为手动模式，已有数据保留但可手动编辑。')) return;
    try {
      const res = await apiCall(`/api/stores/${storeId}/jst-sync`, 'DELETE');
      if (res.success) {
        alert('已解除聚水潭关联');
        refresh();
        // Refresh stores list
        const optRes = await apiCall<{ stores: Store[] }>('/api/options', 'GET');
        if (optRes.success && optRes.data) setStores(optRes.data.stores || []);
      } else {
        alert(res.error || '操作失败');
      }
    } catch {
      alert('操作失败');
    }
  };

  // Check if a store is in jushuitan mode
  const isStoreJstMode = (storeId: string) => {
    const s = stores.find((st) => st.id === storeId);
    return s?.link_mode === 'jushuitan';
  };

  // If all filtered stores are JST mode, disable manual operations
  const allFilteredJstMode = storeFilter.length > 0 && storeFilter.every((id) => isStoreJstMode(id));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">店铺产品管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理店铺上架的产品及规格定价</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openJstDialog}><RefreshCw className="h-4 w-4 mr-1" />从聚水潭导入</Button>
          <Button variant="outline" onClick={openImportDialog} disabled={allFilteredJstMode}><FileSpreadsheet className="h-4 w-4 mr-1" />导入店铺产品</Button>
          <Button variant="outline" onClick={openBatchPkgDialog}><Box className="h-4 w-4 mr-1" />批量设置包装盒</Button>
          <Button variant="outline" onClick={openBatchSalesLevelDialog}><TrendingUp className="h-4 w-4 mr-1" />批量调整销售等级</Button>
          <Button variant="outline" onClick={openClearDialog}><Trash2 className="h-4 w-4 mr-1" />批量清除</Button>
          <Button onClick={openListDialog} disabled={allFilteredJstMode}><Upload className="h-4 w-4 mr-1" />上架产品</Button>
        </div>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索产品名称、SKU..."
        filters={
          <>
            <div className="flex items-center gap-2">
              {stores.map((s) => (
                <label key={s.id} className={`flex cursor-pointer items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1 text-xs hover:bg-muted/50 ${storeFilter.includes(s.id) ? 'border-primary bg-primary/5' : ''}`}>
                  <Checkbox checked={storeFilter.includes(s.id)} onCheckedChange={() => toggleStoreFilter(s.id)} />
                  <span>{s.name}</span>
                  {s.link_mode === 'jushuitan' && (
                    <span className="rounded bg-violet-100 px-1 py-0.5 text-[10px] text-violet-700">聚水潭</span>
                  )}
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
          <Th>店铺</Th><Th>产品</Th><Th>分类</Th><Th>包装盒</Th><Th>规格数</Th><Th>售价范围 <TooltipProvider><Tooltip><TooltipTrigger asChild><span className="inline-flex items-center cursor-help"><HelpCircle className="w-3.5 h-3.5 text-muted-foreground" /></span></TooltipTrigger><TooltipContent className="max-w-xs"><p className="text-xs leading-relaxed">售价指在平台上架商品的价格。平台活动导致价格下降不考虑在内；如手动调价请同步更改；全托管模式下代表供货价。</p></TooltipContent></Tooltip></TooltipProvider></Th><Th>状态</Th><Th>销售等级</Th><Th className="text-right">操作</Th>
        </>}
      >
        {data.map((sp) => {
          const variants = sp.shop_product_variants || [];
          const listedCount = variants.filter((v) => v.status === 'listed').length;
          const isExpanded = expandedRows.has(sp.id);
          const spJstMode = isStoreJstMode(sp.store_id);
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
                <Td className="text-sm text-muted-foreground">{sp.product?.category || '-'}</Td>
                <Td className="text-sm">
                  {sp.package_box ? (
                    <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-700">
                      <Box className="h-3 w-3" />{sp.package_box.name}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">未配置</span>
                  )}
                </Td>
                <Td className="text-sm">
                  {variants.length > 0 ? (
                    <span className="font-mono">{listedCount}/{variants.length}</span>
                  ) : '-'}
                </Td>
                <Td className="font-mono text-sm">{sp.price_range || '-'}</Td>
                <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[sp.status]?.color}`}>{statusLabels[sp.status]?.text}</span></Td>
                <Td><SalesLevelBadge level={sp.sales_level || '平销'} /></Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {sp.isEditable !== false && !spJstMode && (
                      <>
                        <Button variant="ghost" size="sm" title="配置包装盒" onClick={() => openPkgDialog(sp)}><Box className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="sm" title="调整销售等级" onClick={() => openSalesLevelDialog(sp)}><TrendingUp className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(sp)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => setDeleteId(sp.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </>
                    )}
                    {sp.isEditable !== false && spJstMode && (
                      <>
                        <Button variant="ghost" size="sm" title="配置包装盒" onClick={() => openPkgDialog(sp)}><Box className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="sm" title="调整销售等级" onClick={() => openSalesLevelDialog(sp)}><TrendingUp className="h-3.5 w-3.5" /></Button>
                        <span className="text-[10px] text-muted-foreground px-1" title="聚水潭同步产品，SPU/SKU不可编辑">聚水潭同步</span>
                      </>
                    )}
                  </div>
                </Td>
              </tr>
              {isExpanded && variants.length > 0 && (
                <tr className="bg-muted/20">
                  <td></td>
                  <td colSpan={9}>
                    <div className="space-y-1 py-1">
                      {variants.map((v) => (
                        <div key={v.id} className="flex items-center gap-4 rounded border border-border/50 bg-background px-3 py-1.5 text-xs">
                          <span className="font-mono font-medium">{v.product_variant?.sku || '-'}</span>
                          <span className="text-muted-foreground">{v.product_variant?.name || '-'}</span>
                          {v.shop_sku && <span className="text-muted-foreground">店铺SKU: {v.shop_sku}</span>}
                          <span className="font-mono">{v.sale_price ? `${sp.currency} ${v.sale_price}` : '-'}</span>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${statusLabels[v.status]?.color}`}>{statusLabels[v.status]?.text}</span>
                          <select
                            key={`vsl-${v.id}-${v.sales_level}`}
                            defaultValue={v.sales_level || '平销'}
                            onChange={(e) => handleVariantSalesLevelChange(v.id, e.target.value)}
                            className={`rounded border border-border px-1.5 py-0.5 text-[10px] ${salesLevelStyles[v.sales_level || '平销']}`}
                          >
                            {salesLevels.map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
                          </select>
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
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Input value={v.shop_sku || ''} onChange={(e) => { const ns = [...editVariants]; ns[idx] = { ...ns[idx], shop_sku: e.target.value }; setEditVariants(ns); }} placeholder="店铺SKU" className="h-8 text-xs" />
                      <div className="flex items-center gap-1">
                        <Input value={v.sale_price || ''} onChange={(e) => { const ns = [...editVariants]; ns[idx] = { ...ns[idx], sale_price: e.target.value }; setEditVariants(ns); }} type="number" placeholder="售价" className="h-8 text-xs" />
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

      {/* Import Dialog */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>导入店铺产品</DialogTitle>
          </DialogHeader>
          {importResult ? (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                <p className="font-medium text-sm">导入完成</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <p>导入店铺: <span className="font-medium">{importResult.storeName}</span></p>
                  <p>成功导入产品: <span className="font-medium text-emerald-600">{importResult.productCount} 款</span></p>
                  <p>成功导入规格: <span className="font-medium text-emerald-600">{importResult.variantCount} 个</span></p>
                  <p>未匹配中台SKU: <span className={importResult.unmatchedCount > 0 ? 'font-medium text-red-600' : 'text-muted-foreground'}>{importResult.unmatchedCount} 个</span></p>
                  <p>因重复忽略: <span className="text-muted-foreground">{importResult.duplicateCount} 个</span></p>
                </div>
              </div>
              {importResult.unmatchedRows.length > 0 && (
                <div className="space-y-2">
                  {showUnmatched ? (
                    <div className="max-h-48 overflow-auto rounded-lg border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 sticky top-0">
                          <tr><th className="px-3 py-1.5 text-left font-medium">Excel行号</th><th className="px-3 py-1.5 text-left font-medium">店铺SKU</th><th className="px-3 py-1.5 text-left font-medium">中台SKU</th></tr>
                        </thead>
                        <tbody>
                          {importResult.unmatchedRows.map((r, i) => (
                            <tr key={i} className="border-t">
                              <td className="px-3 py-1.5">第{r.rowIndex}行</td>
                              <td className="px-3 py-1.5">{r.shopSku}</td>
                              <td className="px-3 py-1.5 text-red-600">{r.midSku}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setShowUnmatched(true)}>查看未匹配详情</Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={downloadFailedRecords}><Download className="h-3.5 w-3.5 mr-1" />下载失败记录</Button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-3 py-2">
                <div>
                  <Label className="mb-1.5 block">选择店铺</Label>
                  <select value={importStoreId} onChange={(e) => setImportStoreId(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">请选择店铺</option>
                    {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="mb-1.5 block">上传 Excel 文件</Label>
                  <label className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-muted/20 px-4 py-6 cursor-pointer hover:bg-muted/40 transition-colors">
                    <FileSpreadsheet className="h-8 w-8 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">{importFile ? importFile.name : '点击上传或拖拽文件至此'}</span>
                    <span className="text-xs text-muted-foreground/70">支持 .xlsx, .xls</span>
                    <input type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => setImportFile(e.target.files?.[0] || null)} />
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="sm" onClick={downloadImportTemplate}><Download className="h-3.5 w-3.5 mr-1" />下载导入模板</Button>
                  <div className="text-xs text-muted-foreground">第1行表头: 店铺SKU | 中台SKU</div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setImportDialogOpen(false)}>取消</Button>
                <Button onClick={handleImport} disabled={importing || !importStoreId || !importFile}>
                  {importing ? '导入中...' : '开始导入'}
                </Button>
              </DialogFooter>
            </>
          )}
          {importResult && (
            <DialogFooter>
              <Button onClick={() => setImportDialogOpen(false)}>关闭</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Clear Dialog */}
      <Dialog open={clearDialogOpen} onOpenChange={(v) => { setClearDialogOpen(v); if (!v) setClearPreview(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" />批量清除店铺产品</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="mb-1.5 block">选择要清除的店铺</Label>
              <select value={clearStoreId} onChange={(e) => handleClearStoreChange(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择店铺</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            {clearPreview && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                <p className="text-sm text-amber-800 font-medium">此操作将删除该店铺下所有已关联的产品及规格数据，且不可恢复！</p>
                <div className="text-sm text-amber-700">
                  <p>该店铺当前关联产品数: <span className="font-bold">{clearPreview.productCount}</span></p>
                  <p>该店铺当前关联规格数: <span className="font-bold">{clearPreview.variantCount}</span></p>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearDialogOpen(false)}>取消</Button>
            <Button variant="destructive" disabled={!clearPreview || clearing} onClick={() => setClearConfirmOpen(true)}>
              {clearing ? '清除中...' : '确认清除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clear Confirmation */}
      <AlertDialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-red-500" />二次确认</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要清除「{clearPreview?.storeName}」店铺下的所有产品关联吗？
              <br />这将删除:
              <br />• {clearPreview?.productCount || 0} 款产品关联
              <br />• {clearPreview?.variantCount || 0} 个规格关联
              <br /><span className="text-red-600 font-medium">此操作不可恢复！</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleClear} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Package Box Config Dialog */}
      <Dialog open={pkgDialogOpen} onOpenChange={setPkgDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>配置包装盒</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>选择包装盒</Label>
              <select
                value={pkgBoxId}
                onChange={(e) => setPkgBoxId(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">不使用包装盒</option>
                {packageBoxes.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <p className="text-xs text-muted-foreground">包装盒信息将用于生成标签组发货文件</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPkgDialogOpen(false)}>取消</Button>
            <Button onClick={handleSavePkg} disabled={pkgSaving}>{pkgSaving ? '保存中...' : '保存'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Package Box Dialog */}
      <Dialog open={batchPkgOpen} onOpenChange={setBatchPkgOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>批量设置包装盒</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>选择店铺 <span className="text-muted-foreground">（已选 {batchPkgStoreIds.length}）</span></Label>
              <div className="mt-1 max-h-40 space-y-1 overflow-auto rounded-lg border p-2">
                {stores.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-muted/50">
                    <Checkbox
                      checked={batchPkgStoreIds.includes(s.id)}
                      onCheckedChange={() => toggleBatchPkgStore(s.id)}
                    />
                    <span className="text-sm">{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label>产品分类筛选 <span className="text-muted-foreground">（可选，不选则全部）</span></Label>
              {availableCategories.length > 0 ? (
                <div className="mt-1 max-h-40 space-y-1 overflow-auto rounded-lg border p-2">
                  {availableCategories.map((cat) => (
                    <label key={cat} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-muted/50">
                      <Checkbox
                        checked={batchPkgCategories.includes(cat)}
                        onCheckedChange={() => toggleBatchPkgCategory(cat)}
                      />
                      <span className="text-sm">{cat}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">暂无分类数据</p>
              )}
            </div>
            <div>
              <Label>选择包装盒 <span className="text-destructive">*</span></Label>
              <select
                value={batchPkgBoxId}
                onChange={(e) => setBatchPkgBoxId(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">请选择包装盒</option>
                {packageBoxes.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchPkgOpen(false)}>取消</Button>
            <Button onClick={handleBatchSavePkg} disabled={batchPkgSaving || !batchPkgBoxId || batchPkgStoreIds.length === 0}>
              {batchPkgSaving ? '设置中...' : '批量设置'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sales Level Dialog - single product */}
      <Dialog open={salesLevelOpen} onOpenChange={setSalesLevelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>调整销售等级</DialogTitle>
            <DialogDescription>{salesLevelTarget?.productName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>选择等级</Label>
              <div className="flex flex-wrap gap-2">
                {salesLevels.map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setSalesLevelValue(lvl)}
                    className={`rounded-lg border px-3 py-1.5 text-sm transition-all ${salesLevelValue === lvl ? salesLevelStyles[lvl] + ' ring-2 ring-offset-1' : 'border-border bg-background hover:bg-muted'}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSalesLevelOpen(false)}>取消</Button>
            <Button onClick={handleSaveSalesLevel}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Sales Level Dialog */}
      <Dialog open={batchSalesLevelOpen} onOpenChange={setBatchSalesLevelOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>批量调整销售等级</DialogTitle>
            <DialogDescription>按店铺和分类筛选产品，批量设置销售等级</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>选择店铺 <span className="text-muted-foreground">（已选 {batchSalesLevelStoreIds.length}）</span></Label>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto rounded border border-border p-2">
                {stores.map((s) => (
                  <label key={s.id} className="flex items-center gap-1 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={batchSalesLevelStoreIds.includes(s.id)}
                      onChange={(e) => {
                        if (e.target.checked) setBatchSalesLevelStoreIds(prev => [...prev, s.id]);
                        else setBatchSalesLevelStoreIds(prev => prev.filter(id => id !== s.id));
                      }}
                      className="rounded"
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>分类筛选 <span className="text-muted-foreground">（可选，不选=全部）</span></Label>
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto rounded border border-border p-2">
                {[...new Set(availableCategories.map((cat) => cat).filter(Boolean))].map((cat) => (
                  <label key={cat} className="flex items-center gap-1 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={batchSalesLevelCategories.includes(cat)}
                      onChange={(e) => {
                        if (e.target.checked) setBatchSalesLevelCategories(prev => [...prev, cat]);
                        else setBatchSalesLevelCategories(prev => prev.filter(c => c !== cat));
                      }}
                      className="rounded"
                    />
                    {cat}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>选择等级</Label>
              <div className="flex flex-wrap gap-2">
                {salesLevels.map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setBatchSalesLevelValue(lvl)}
                    className={`rounded-lg border px-3 py-1.5 text-sm transition-all ${batchSalesLevelValue === lvl ? salesLevelStyles[lvl] + ' ring-2 ring-offset-1' : 'border-border bg-background hover:bg-muted'}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchSalesLevelOpen(false)}>取消</Button>
            <Button onClick={handleBatchSaveSalesLevel} disabled={batchSalesLevelSaving || batchSalesLevelStoreIds.length === 0}>
              {batchSalesLevelSaving ? '设置中...' : '批量设置'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* JST (聚水潭) Sync Dialog */}
      <Dialog open={jstDialogOpen} onOpenChange={(v) => !v && setJstDialogOpen(false)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-violet-600" />
              从聚水潭导入店铺产品
            </DialogTitle>
            <DialogDescription>
              选择已配置聚水潭ID的店铺，系统将调用聚水潭API获取该店铺已上架的产品，并自动匹配产品管理中的SPU/SKU。
            </DialogDescription>
          </DialogHeader>

          {jstResult ? (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                <p className="font-medium text-sm text-emerald-800">同步完成</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <p>店铺: <span className="font-medium">{jstResult.storeName}</span></p>
                  <p>聚水潭ID: <span className="font-mono text-muted-foreground">{jstResult.jstShopId}</span></p>
                  <p>获取SPU总数: <span className="font-medium">{jstResult.totalSpus}</span></p>
                  <p>获取SKU总数: <span className="font-medium">{jstResult.totalSkus}</span></p>
                  <p>匹配SPU: <span className="font-medium text-emerald-600">{jstResult.matchedSpus}</span></p>
                  <p>匹配SKU: <span className="font-medium text-emerald-600">{jstResult.matchedSkus}</span></p>
                  <p>导入SPU: <span className="font-medium text-emerald-600">{jstResult.createdSpus}</span></p>
                  <p>导入SKU: <span className="font-medium text-emerald-600">{jstResult.createdSkus}</span></p>
                </div>
                {jstResult.unmatchedSkus > 0 && jstResult.unmatchedSkuList && jstResult.unmatchedSkuList.length > 0 && (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-red-600">未匹配SKU: {jstResult.unmatchedSkus}</span>
                    <Button variant="link" className="h-auto p-0 text-xs text-red-600 underline" onClick={() => { setUnmatchedSkuList(jstResult.unmatchedSkuList); setUnmatchedSkuDialogOpen(true); }}>查看列表</Button>
                  </div>
                )}
              </div>
              {jstResult.unmatchedSpuList?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-red-600">未匹配SPU ({jstResult.unmatchedSpuList.length})</p>
                  <div className="max-h-40 overflow-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 sticky top-0">
                        <tr><th className="px-3 py-1.5 text-left font-medium">SPU编码</th><th className="px-3 py-1.5 text-left font-medium">产品名称</th><th className="px-3 py-1.5 text-right font-medium">SKU数</th></tr>
                      </thead>
                      <tbody>
                        {jstResult.unmatchedSpuList.map((u, i) => (
                          <tr key={i} className="border-t">
                            <td className="px-3 py-1.5 font-mono text-red-600">{u.spu}</td>
                            <td className="px-3 py-1.5 text-muted-foreground">{u.name}</td>
                            <td className="px-3 py-1.5 text-right">{u.skuCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground">未匹配的SPU表示产品管理中不存在对应SPU编码的产品，请在产品管理中先同步产品数据。</p>
                </div>
              )}
            </div>
          ) : !jstPreview ? (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>选择店铺 <span className="text-xs text-muted-foreground">（仅显示已配置聚水潭ID的店铺）</span></Label>
                {jstStores.length === 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    暂无店铺配置了聚水潭ID。请先在「平台店铺管理」中为店铺填写聚水潭ID。
                  </div>
                ) : (
                  <div className="max-h-48 space-y-1 overflow-auto rounded-lg border p-2">
                    {jstStores.map((s) => (
                      <label key={s.id} className={`flex cursor-pointer items-center gap-2 rounded px-3 py-2 hover:bg-muted/50 ${jstStoreId === s.id ? 'bg-violet-50 ring-1 ring-violet-300' : ''}`}>
                        <Checkbox checked={jstStoreId === s.id} onCheckedChange={() => setJstStoreId(s.id)} />
                        <span className="text-sm font-medium">{s.name}</span>
                        <span className="text-xs text-muted-foreground">聚水潭ID: {s.jst_shop_id}</span>
                        {s.link_mode === 'jushuitan' && (
                          <span className="ml-auto rounded bg-violet-100 px-1.5 py-0.5 text-[10px] text-violet-700">已关联聚水潭</span>
                        )}
                      </label>
                    ))}
                  </div>
                )}
              </div>
              {jstError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{jstError}</div>
              )}
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">预览结果 - {jstPreview.storeName}</p>
                  <span className="text-xs text-muted-foreground">聚水潭ID: {jstPreview.jstShopId}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <p>获取SPU总数: <span className="font-medium">{jstPreview.totalSpus}</span></p>
                  <p>获取SKU总数: <span className="font-medium">{jstPreview.totalSkus}</span></p>
                  <p>匹配SPU: <span className="font-medium text-emerald-600">{jstPreview.matchedSpus}</span></p>
                  <p>未匹配SPU: <span className="font-medium text-red-600">{jstPreview.unmatchedSpus}</span></p>
                  <p>匹配SKU: <span className="font-medium text-emerald-600">{jstPreview.matchedSkus}</span></p>
                  <p>未匹配SKU: <span className="font-medium text-red-600">{jstPreview.unmatchedSkus}</span>
                    {jstPreview.unmatchedSkus > 0 && jstPreview.unmatchedSkuList && (
                      <Button variant="link" className="h-auto p-0 ml-1 text-xs text-red-600 underline" onClick={() => { setUnmatchedSkuList(jstPreview.unmatchedSkuList); setUnmatchedSkuDialogOpen(true); }}>查看列表</Button>
                    )}
                  </p>
                </div>
              </div>
              {jstPreview.currentLinkMode === 'manual' && jstPreview.matchedSpus > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  <strong>注意：</strong>该店铺当前为手动模式，同步后将<strong>替换</strong>该店铺所有现有店铺产品数据，且切换为聚水潭模式（SPU/SKU不可手动编辑）。
                </div>
              )}
              {jstPreview.unmatchedSpuList?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-red-600">未匹配SPU ({jstPreview.unmatchedSpuList.length})</p>
                  <div className="max-h-32 overflow-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 sticky top-0">
                        <tr><th className="px-3 py-1.5 text-left font-medium">SPU编码</th><th className="px-3 py-1.5 text-left font-medium">产品名称</th><th className="px-3 py-1.5 text-right font-medium">SKU数</th></tr>
                      </thead>
                      <tbody>
                        {jstPreview.unmatchedSpuList.map((u, i) => (
                          <tr key={i} className="border-t">
                            <td className="px-3 py-1.5 font-mono text-red-600">{u.spu}</td>
                            <td className="px-3 py-1.5 text-muted-foreground">{u.name}</td>
                            <td className="px-3 py-1.5 text-right">{u.skuCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {jstError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{jstError}</div>
              )}
            </div>
          )}

          <DialogFooter>
            {jstResult ? (
              <Button onClick={() => setJstDialogOpen(false)}>关闭</Button>
            ) : !jstPreview ? (
              <>
                <Button variant="outline" onClick={() => setJstDialogOpen(false)}>取消</Button>
                <Button onClick={handleJstPreview} disabled={jstPreviewing || !jstStoreId}>
                  {jstPreviewing ? '获取中...' : '预览聚水潭产品'}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => { setJstPreview(null); setJstError(''); }}>返回</Button>
                <Button onClick={handleJstSync} disabled={jstSyncing || jstPreview.matchedSpus === 0}>
                  {jstSyncing ? '同步中...' : '确认同步'}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unmatched SKU Detail Dialog */}
      <Dialog open={unmatchedSkuDialogOpen} onOpenChange={setUnmatchedSkuDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>未匹配SKU列表 ({unmatchedSkuList.length})</DialogTitle>
            <DialogDescription>
              以下SKU在产品管理中未找到对应的商品编码，无法建立关联关系。
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">SKU编码</th>
                  <th className="px-3 py-2 text-left font-medium">店铺SKU</th>
                  <th className="px-3 py-2 text-left font-medium">所属SPU</th>
                  <th className="px-3 py-2 text-left font-medium">产品名称</th>
                  <th className="px-3 py-2 text-left font-medium">规格属性</th>
                </tr>
              </thead>
              <tbody>
                {unmatchedSkuList.map((u, i) => (
                  <tr key={i} className="border-t hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono text-red-600">{u.sku}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{u.shopSku}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{u.spu}</td>
                    <td className="px-3 py-2 text-muted-foreground">{u.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{u.propertiesValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button onClick={() => setUnmatchedSkuDialogOpen(false)}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
