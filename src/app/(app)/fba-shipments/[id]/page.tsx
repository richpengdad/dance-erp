'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Package, Box, FileSpreadsheet, Plus, Trash2, Download, Eye, RefreshCw, Copy, Layers, Pencil, CheckCircle2, Filter, Save, AlertTriangle, Search, CopyCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { apiCall } from '@/hooks/use-api';
import type { FbaShipment, FbaShipmentItem, FbaShipmentBox } from '@/lib/types';
import { PACKAGE_TYPES } from '@/lib/fba-utils';

const statusLabels: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'bg-gray-100 text-gray-600' },
  boxed: { text: '已装箱', color: 'bg-blue-100 text-blue-700' },
  picked_up: { text: '已提货', color: 'bg-amber-100 text-amber-700' },
  arrived: { text: '已到达', color: 'bg-purple-100 text-purple-700' },
  warehoused: { text: '已入仓', color: 'bg-emerald-100 text-emerald-700' },
};

interface GeneratedFile {
  name: string;
  type: string;
  size: number;
  data: string;
  preview: Array<Record<string, unknown>>;
}

export default function FbaShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [shipment, setShipment] = useState<FbaShipment | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'items' | 'unmapped' | 'boxes' | 'files'>('items');

  // Box dialog state
  const [boxOpen, setBoxOpen] = useState(false);
  const [boxForm, setBoxForm] = useState({ box_no: '', weight_kg: '', length_cm: '', width_cm: '', height_cm: '' });
  const [boxItems, setBoxItems] = useState<Record<string, number>>({});
  const [savingBox, setSavingBox] = useState(false);

  // Generated files
  const [generatedFiles, setGeneratedFiles] = useState<GeneratedFile[]>([]);
  const [previewFile, setPreviewFile] = useState<GeneratedFile | null>(null);
  const [generating, setGenerating] = useState(false);

  // Multi-copy dialog state
  const [multiCopyOpen, setMultiCopyOpen] = useState(false);
  const [multiCopySource, setMultiCopySource] = useState<FbaShipmentBox | null>(null);
  const [multiCopyCount, setMultiCopyCount] = useState(1);
  const [multiCopyBoxNos, setMultiCopyBoxNos] = useState<string[]>([]);
  const [multiCopySaving, setMultiCopySaving] = useState(false);

  // Item filter & edit state
  const [showUnpackedOnly, setShowUnpackedOnly] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingQty, setEditingQty] = useState<number>(0);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const [batchEditItems, setBatchEditItems] = useState<Record<string, number>>({});
  const [batchEditSaving, setBatchEditSaving] = useState(false);

  // Box edit mode (editing existing box vs creating new)
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);

  // Remap unmapped SKU state
  const [remapItemId, setRemapItemId] = useState<string | null>(null);
  const [remapOpen, setRemapOpen] = useState(false);
  const [remapSearch, setRemapSearch] = useState('');
  const [remapResults, setRemapResults] = useState<Array<{ variant_id: string; label: string; variant_sku: string; product_name: string }>>([]);
  const [remapSelected, setRemapSelected] = useState<string | null>(null);
  const [remapSaving, setRemapSaving] = useState(false);

  // Invoice dialog state
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceGenerating, setInvoiceGenerating] = useState(false);
  const [invoiceHeader, setInvoiceHeader] = useState({ address: '', amazonRef: '', fbaId: '' });
  const [invoiceProducts, setInvoiceProducts] = useState<Array<{ nameCn: string; nameEn: string; hsCode: string; unitPrice: string; brandType: string; model: string; material: string; purpose: string; hasBattery: string; purchaseValue: string }>>([]);
  const [invoiceSummary, setInvoiceSummary] = useState({ totalBoxes: '', totalQty: '', totalValue: '', totalNetWeight: '', totalGrossWeight: '', cbm: '', warehouseCode: '' });
  const [invoiceBoxIds, setInvoiceBoxIds] = useState<string[]>([]);

  // Manual add product state
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [addProductSearch, setAddProductSearch] = useState('');
  const [addProductResults, setAddProductResults] = useState<Array<{ variant_id: string; label: string; variant_sku: string; product_name: string }>>([]);
  const [addProductSelected, setAddProductSelected] = useState<string | null>(null);
  const [addProductForm, setAddProductForm] = useState({ merchant_sku: '', product_name: '', actual_qty: 0, units_per_box: 0 });
  const [addProductSaving, setAddProductSaving] = useState(false);

  // Logistics cost dialog state
  const [logisticsOpen, setLogisticsOpen] = useState(false);
  const [logisticsForm, setLogisticsForm] = useState({
    ship_date: '', ship_method: '', freight_pieces: '', chargeable_weight: '',
    freight_cost_name: '', freight_amount: '', freight_currency: 'CNY',
    freight_unit_price: '', freight_zipcode: '', warehouse_code: '', freight_remark: '',
  });
  const [logisticsSaving, setLogisticsSaving] = useState(false);
  const [showPickUpDialog, setShowPickUpDialog] = useState(false);
  const [pickUpDate, setPickUpDate] = useState('');
  const [pickUpSaving, setPickUpSaving] = useState(false);

  // Arrived dialog state
  const [arrivedOpen, setArrivedOpen] = useState(false);
  const [arrivedDate, setArrivedDate] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);

  // Whether editing is locked (after picked_up)
  const isLocked = shipment ? ['picked_up', 'arrived', 'warehoused'].includes(shipment.status) : false;

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    const res = await apiCall<FbaShipment>(`/api/fba-shipments/${id}`, 'GET');
    setLoading(false);
    if (res.success && res.data) {
      setShipment(res.data);
      // Restore generated files from database
      const shipData = res.data as FbaShipment & { generated_files?: GeneratedFile[] };
      if (shipData.generated_files && shipData.generated_files.length > 0) {
        setGeneratedFiles(shipData.generated_files);
      }
    }
  };

  const handleSaveBox = async () => {
    setSavingBox(true);
    const boxItemsArr = Object.entries(boxItems)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const item = shipment?.items?.find((i) => i.id === itemId);
        return {
          item_id: itemId,
          merchant_sku: item?.merchant_sku || '',
          original_sku: item?.original_sku || null,
          quantity: qty,
        };
      });

    const payload = {
      ...boxForm,
      weight_kg: parseFloat(boxForm.weight_kg),
      length_cm: parseFloat(boxForm.length_cm),
      width_cm: parseFloat(boxForm.width_cm),
      height_cm: parseFloat(boxForm.height_cm),
      items: boxItemsArr,
    };

    let res;
    if (editingBoxId) {
      res = await apiCall(`/api/fba-shipments/${id}/boxes/${editingBoxId}`, 'PUT', payload);
    } else {
      res = await apiCall(`/api/fba-shipments/${id}/boxes`, 'POST', payload);
    }
    setSavingBox(false);
    if (res.success) {
      setBoxOpen(false);
      setBoxForm({ box_no: '', weight_kg: '', length_cm: '', width_cm: '', height_cm: '' });
      setBoxItems({});
      setEditingBoxId(null);
      loadDetail();
    } else {
      alert(res.error || '保存失败');
    }
  };

  const handleEditBox = (box: FbaShipmentBox) => {
    setEditingBoxId(box.id);
    setBoxForm({
      box_no: box.box_no,
      weight_kg: String(box.weight_kg),
      length_cm: String(box.length_cm),
      width_cm: String(box.width_cm),
      height_cm: String(box.height_cm),
    });
    const newBoxItems: Record<string, number> = {};
    if (box.items) {
      for (const bi of box.items) {
        newBoxItems[bi.item_id] = bi.quantity;
      }
    }
    setBoxItems(newBoxItems);
    setBoxOpen(true);
  };

  const handleEditItemQty = (item: FbaShipmentItem) => {
    setEditingItemId(item.id);
    setEditingQty(item.actual_qty);
  };

  const handleSaveItemQty = async () => {
    if (!editingItemId) return;
    const packed = packedQtyMap[editingItemId] || 0;
    if (editingQty < packed) {
      alert(`发货数量不能小于已装箱数量（${packed}）`);
      return;
    }
    const res = await apiCall(`/api/fba-shipments/${id}/items`, 'PUT', {
      items: [{ id: editingItemId, actual_qty: editingQty }],
    });
    if (res.success) {
      setEditingItemId(null);
      loadDetail();
    } else {
      alert(res.error || '保存失败');
    }
  };

  const handleOpenBatchEdit = () => {
    const map: Record<string, number> = {};
    for (const item of mappedItems) {
      map[item.id] = item.actual_qty;
    }
    setBatchEditItems(map);
    setBatchEditOpen(true);
  };

  const handleSaveBatchEdit = async () => {
    const changedItems = mappedItems
      .filter((item) => batchEditItems[item.id] !== item.actual_qty)
      .map((item) => ({ id: item.id, actual_qty: batchEditItems[item.id] }));
    if (changedItems.length === 0) {
      setBatchEditOpen(false);
      return;
    }
    // Validate: new qty can't be less than packed qty
    for (const ci of changedItems) {
      const packed = packedQtyMap[ci.id] || 0;
      if (ci.actual_qty < packed) {
        const itemName = items.find((i) => i.id === ci.id);
        alert(`${itemName?.merchant_sku || 'SKU'}: 发货数量不能小于已装箱数量（${packed}）`);
        return;
      }
    }
    setBatchEditSaving(true);
    const res = await apiCall(`/api/fba-shipments/${id}/items`, 'PUT', { items: changedItems });
    setBatchEditSaving(false);
    if (res.success) {
      setBatchEditOpen(false);
      loadDetail();
    } else {
      alert(res.error || '保存失败');
    }
  };

  const handleDeleteBox = async (boxId: string) => {
    if (!confirm('确定删除此装箱数据？')) return;
    const res = await apiCall(`/api/fba-shipments/${id}/boxes/${boxId}`, 'DELETE');
    if (res.success) {
      loadDetail();
    }
  };

  const handleCopyLastBox = () => {
    if (!shipment || !shipment.boxes || shipment.boxes.length === 0) return;
    handleCopyBox(shipment.boxes[shipment.boxes.length - 1]);
  };

  const handleCopyBox = (sourceBox: FbaShipmentBox) => {
    setEditingBoxId(null);
    setBoxForm({
      box_no: '',
      weight_kg: String(sourceBox.weight_kg),
      length_cm: String(sourceBox.length_cm),
      width_cm: String(sourceBox.width_cm),
      height_cm: String(sourceBox.height_cm),
    });

    // Copy item selections, but skip items that are fully packed (using ALL boxes)
    const newBoxItems: Record<string, number> = {};
    if (sourceBox.items) {
      for (const bi of sourceBox.items) {
        const item = items.find((i) => i.id === bi.item_id);
        if (!item) continue;
        const packed = packedQtyMap[bi.item_id] || 0;
        const remaining = item.actual_qty - packed;
        if (remaining > 0) {
          newBoxItems[bi.item_id] = Math.min(bi.quantity, remaining);
        }
      }
    }
    setBoxItems(newBoxItems);
  };

  // Calculate max copies for multi-copy based on remaining quantities
  const calcMaxCopies = (sourceBox: FbaShipmentBox): number => {
    if (!sourceBox.items || sourceBox.items.length === 0) return 0;
    let maxCopies = Infinity;
    for (const bi of sourceBox.items) {
      const item = items.find((i) => i.id === bi.item_id);
      if (!item) return 0;
      const packed = packedQtyMap[bi.item_id] || 0;
      const remaining = item.actual_qty - packed;
      const perBox = bi.quantity;
      if (perBox <= 0) return 0;
      const possible = Math.floor(remaining / perBox);
      maxCopies = Math.min(maxCopies, possible);
    }
    return maxCopies === Infinity ? 0 : maxCopies;
  };

  const handleOpenMultiCopy = (box: FbaShipmentBox) => {
    const max = calcMaxCopies(box);
    if (max <= 0) {
      alert('该箱内商品的剩余发货数量不足，无法复制');
      return;
    }
    setMultiCopySource(box);
    setMultiCopyCount(1);
    setMultiCopyBoxNos(['']);
    setMultiCopyOpen(true);
  };

  const handleMultiCopyCountChange = (count: number) => {
    const max = multiCopySource ? calcMaxCopies(multiCopySource) : 0;
    const actual = Math.min(Math.max(1, count), max);
    setMultiCopyCount(actual);
    setMultiCopyBoxNos(Array.from({ length: actual }, (_, i) => multiCopyBoxNos[i] || ''));
  };

  const handleSaveMultiCopy = async () => {
    if (!multiCopySource) return;
    // Validate all box numbers are filled
    if (multiCopyBoxNos.some((bn) => !bn.trim())) {
      alert('请填写所有箱号');
      return;
    }
    setMultiCopySaving(true);
    const sourceItems = (multiCopySource.items || []).map((bi) => ({
      item_id: bi.item_id,
      merchant_sku: bi.merchant_sku,
      original_sku: bi.original_sku,
      quantity: bi.quantity,
    }));

    let successCount = 0;
    let lastError = '';
    for (let i = 0; i < multiCopyCount; i++) {
      const res = await apiCall(`/api/fba-shipments/${id}/boxes`, 'POST', {
        box_no: multiCopyBoxNos[i],
        weight_kg: parseFloat(String(multiCopySource.weight_kg)),
        length_cm: parseFloat(String(multiCopySource.length_cm)),
        width_cm: parseFloat(String(multiCopySource.width_cm)),
        height_cm: parseFloat(String(multiCopySource.height_cm)),
        items: sourceItems,
      });
      if (res.success) {
        successCount++;
      } else {
        lastError = res.error || '未知错误';
        break;
      }
    }
    setMultiCopySaving(false);
    if (successCount > 0) {
      setMultiCopyOpen(false);
      loadDetail();
      if (lastError) {
        alert(`成功复制 ${successCount} 箱，但后续失败: ${lastError}`);
      }
    } else {
      alert(lastError || '复制失败');
    }
  };

  // Search product variants for remap / manual add
  const searchVariants = async (keyword: string, setResults: (r: Array<{ variant_id: string; label: string; variant_sku: string; product_name: string }>) => void) => {
    if (!keyword.trim()) {
      setResults([]);
      return;
    }
    const res = await apiCall<{ items: Array<{ variant_id: string; variant_sku: string; variant_name: string; product_name: string; product_sku: string; color: string | null; size: string | null }> }>(`/api/product-variants/search?q=${encodeURIComponent(keyword)}`, 'GET');
    if (res.success && res.data) {
      // Build a display label from product name + color/size
      const mapped = res.data.items.map((v) => {
        const parts = [v.product_name];
        if (v.color) parts.push(v.color);
        if (v.size) parts.push(v.size);
        return {
          variant_id: v.variant_id,
          variant_sku: v.variant_sku,
          product_name: v.product_name,
          label: parts.join(' '),
        };
      });
      setResults(mapped);
    }
  };

  // Remap handler
  const handleOpenRemap = (item: FbaShipmentItem) => {
    setRemapItemId(item.id);
    setRemapSearch(item.merchant_sku || '');
    setRemapResults([]);
    setRemapSelected(null);
    setRemapOpen(true);
    // Auto-search with current merchant_sku
    if (item.merchant_sku) {
      searchVariants(item.merchant_sku, setRemapResults);
    }
  };

  const handleSaveRemap = async () => {
    if (!remapItemId || !remapSelected) {
      alert('请选择一个产品规格');
      return;
    }
    setRemapSaving(true);
    const variant = remapResults.find((r) => r.variant_id === remapSelected);
    const res = await apiCall(`/api/fba-shipments/${id}/items/${remapItemId}`, 'PUT', {
      variant_id: remapSelected,
      merchant_sku: variant?.variant_sku || addProductForm.merchant_sku,
    });
    setRemapSaving(false);
    if (res.success) {
      setRemapOpen(false);
      loadDetail();
    } else {
      alert(res.error || '保存失败');
    }
  };

  // Delete unmapped item
  const handleDeleteItem = async (itemId: string) => {
    if (!confirm('确认删除这条记录？')) return;
    const res = await apiCall(`/api/fba-shipments/${id}/items/${itemId}`, 'DELETE');
    if (res.success) {
      loadDetail();
    } else {
      alert(res.error || '删除失败');
    }
  };

  // Manual add product
  const handleOpenAddProduct = () => {
    setAddProductSearch('');
    setAddProductResults([]);
    setAddProductSelected(null);
    setAddProductForm({ merchant_sku: '', product_name: '', actual_qty: 0, units_per_box: 0 });
    setAddProductOpen(true);
  };

  const handleSelectVariant = (variantId: string) => {
    setAddProductSelected(variantId);
    const variant = addProductResults.find((r) => r.variant_id === variantId);
    if (variant) {
      setAddProductForm({
        merchant_sku: variant.variant_sku,
        product_name: variant.label,
        actual_qty: addProductForm.actual_qty,
        units_per_box: addProductForm.units_per_box,
      });
    }
  };

  const handleSaveAddProduct = async () => {
    if (!addProductSelected) {
      alert('请选择一个产品规格');
      return;
    }
    if (addProductForm.actual_qty <= 0) {
      alert('发货数量必须大于0');
      return;
    }
    setAddProductSaving(true);
    const res = await apiCall(`/api/fba-shipments/${id}/items`, 'POST', {
      variant_id: addProductSelected,
      merchant_sku: addProductForm.merchant_sku,
      product_name: addProductForm.product_name,
      actual_qty: addProductForm.actual_qty,
      units_per_box: addProductForm.units_per_box,
    });
    setAddProductSaving(false);
    if (res.success) {
      setAddProductOpen(false);
      loadDetail();
    } else {
      alert(res.error || '添加失败');
    }
  };

  // Calculate packed quantity per item from existing boxes
  // When editing a box, exclude that box so its items aren't "fully packed"
  const packedQtyMap: Record<string, number> = {};
  for (const box of (shipment?.boxes || [])) {
    if (editingBoxId && box.id === editingBoxId) continue;
    if (box.items) {
      for (const bi of box.items) {
        packedQtyMap[bi.item_id] = (packedQtyMap[bi.item_id] || 0) + bi.quantity;
      }
    }
  }

  const handleGenerate = async () => {
    setGenerating(true);
    const res = await apiCall<{ files: GeneratedFile[] }>(`/api/fba-shipments/${id}/generate`, 'POST');
    setGenerating(false);
    if (res.success && res.data) {
      setGeneratedFiles(res.data.files);
      setActiveTab('files');
      await loadDetail();
    } else {
      alert(res.error || '生成失败');
    }
  };

  // Invoice: open dialog with pre-filled data from boxes
  const handleOpenInvoice = () => {
    // Pre-fill box IDs from boxes
    const boxIdList = boxes
      .map((b) => b.box_no)
      .filter(Boolean)
      .map((no, idx) => {
        // Generate FBA box ID format: {fbaId}U{sequence}
        const seq = String(idx + 1).padStart(6, '0');
        return `${shipment?.shipment_no || 'FBA'}U${seq}`;
      });
    setInvoiceBoxIds(boxIdList);

    // Pre-fill summary from shipment data
    const totalBoxes = boxes.length;
    const totalQty = items.reduce((sum, it) => sum + (Number(it.actual_qty) || 0), 0);
    const totalGrossWeight = boxes.reduce((sum, b) => sum + (Number(b.weight_kg) || 0), 0);
    const totalNetWeight = totalGrossWeight > 0 ? totalGrossWeight * 0.95 : 0; // estimate: 95% of gross
    const totalVolume = boxes.reduce((sum, b) => {
      const l = Number(b.length_cm) || 0;
      const w = Number(b.width_cm) || 0;
      const h = Number(b.height_cm) || 0;
      return sum + (l * w * h) / 1_000_000; // cm³ → m³ (CBM)
    }, 0);

    setInvoiceHeader({
      address: '',
      amazonRef: '',
      fbaId: shipment?.shipment_no || '',
    });

    // Pre-fill products from items (unique by product_id / SPU level)
    const seenProductIds = new Set<string>();
    const productRows = items
      .filter((it) => {
        const pid = it.product_id || it.merchant_sku || '';
        if (seenProductIds.has(pid)) return false;
        seenProductIds.add(pid);
        return true;
      })
      .map((it) => ({
        nameCn: it.product_name || '',
        nameEn: '',
        hsCode: '',
        unitPrice: '',
        brandType: '1',
        model: '',
        material: '',
        purpose: 'Dancing',
        hasBattery: '否',
        purchaseValue: '',
      }));

    setInvoiceProducts(productRows);

    setInvoiceSummary({
      totalBoxes: String(totalBoxes),
      totalQty: String(totalQty),
      totalValue: '',
      totalNetWeight: totalNetWeight ? String(Math.round(totalNetWeight)) : '',
      totalGrossWeight: totalGrossWeight ? String(Math.round(totalGrossWeight)) : '',
      cbm: totalVolume ? totalVolume.toFixed(3) : '',
      warehouseCode: '',
    });

    setInvoiceOpen(true);
  };

  const [invoiceBatch, setInvoiceBatch] = useState<{ hsCode: string; brandType: string; material: string; purpose: string; hasBattery: string }>({ hsCode: '', brandType: '', material: '', purpose: '', hasBattery: '' });
  const [batchOpen, setBatchOpen] = useState(false);

  const handleAddInvoiceProduct = () => {
    setInvoiceProducts([...invoiceProducts, { nameCn: '', nameEn: '', hsCode: '', unitPrice: '', brandType: '1', model: '', material: '', purpose: 'Dancing', hasBattery: '否', purchaseValue: '' }]);
  };

  const handleRemoveInvoiceProduct = (idx: number) => {
    setInvoiceProducts(invoiceProducts.filter((_, i) => i !== idx));
  };

  const handleApplyBatch = () => {
    setInvoiceProducts(invoiceProducts.map((p) => ({
      ...p,
      ...(invoiceBatch.hsCode ? { hsCode: invoiceBatch.hsCode } : {}),
      ...(invoiceBatch.brandType ? { brandType: invoiceBatch.brandType } : {}),
      ...(invoiceBatch.material ? { material: invoiceBatch.material } : {}),
      ...(invoiceBatch.purpose ? { purpose: invoiceBatch.purpose } : {}),
      ...(invoiceBatch.hasBattery ? { hasBattery: invoiceBatch.hasBattery } : {}),
    })));
    setBatchOpen(false);
  };

  const handleGenerateInvoice = async () => {
    if (!invoiceProducts.length) {
      alert('至少需要一条产品信息');
      return;
    }
    setInvoiceGenerating(true);
    const res = await apiCall<{ fileName: string; size: number; data: string }>(`/api/fba-shipments/${id}/generate-invoice`, 'POST', {
      address: invoiceHeader.address,
      amazonRef: invoiceHeader.amazonRef,
      fbaId: invoiceHeader.fbaId,
      products: invoiceProducts.map((p) => ({
        nameCn: p.nameCn,
        nameEn: p.nameEn,
        hsCode: p.hsCode,
        unitPrice: p.unitPrice ? Number(p.unitPrice) : null,
        brandType: p.brandType ? Number(p.brandType) : null,
        model: p.model,
        material: p.material,
        purpose: p.purpose,
        hasBattery: p.hasBattery,
        purchaseValue: p.purchaseValue ? Number(p.purchaseValue) : null,
      })),
      summary: {
        totalBoxes: invoiceSummary.totalBoxes ? Number(invoiceSummary.totalBoxes) : null,
        totalQty: invoiceSummary.totalQty ? Number(invoiceSummary.totalQty) : null,
        totalValue: invoiceSummary.totalValue ? Number(invoiceSummary.totalValue) : null,
        totalNetWeight: invoiceSummary.totalNetWeight ? Number(invoiceSummary.totalNetWeight) : null,
        totalGrossWeight: invoiceSummary.totalGrossWeight ? Number(invoiceSummary.totalGrossWeight) : null,
        cbm: invoiceSummary.cbm ? Number(invoiceSummary.cbm) : null,
        warehouseCode: invoiceSummary.warehouseCode,
      },
      boxIds: invoiceBoxIds,
    });
    setInvoiceGenerating(false);
    if (res.success && res.data) {
      // Download the generated file
      const blob = new Blob([Uint8Array.from(atob(res.data.data), (c) => c.charCodeAt(0))], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.data.fileName;
      a.click();
      URL.revokeObjectURL(url);

      setInvoiceOpen(false);
      await loadDetail();
      setActiveTab('files');
    } else {
      alert(res.error || '生成发票失败');
    }
  };

  const handleDownload = (file: GeneratedFile) => {
    const isXls = file.name.endsWith('.xls');
    const blob = new Blob([Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))], {
      type: isXls
        ? 'application/vnd.ms-excel'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Confirm pickup - show dialog to pick date
  const handleConfirmPickUp = () => {
    setPickUpDate('');
    setShowPickUpDialog(true);
  };

  const handlePickUpSubmit = async () => {
    if (!pickUpDate) {
      alert('请选择提货日期');
      return;
    }
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (new Date(pickUpDate) > today) {
      alert('提货日期不能超过今天');
      return;
    }
    setPickUpSaving(true);
    try {
      await apiCall(`/api/fba-shipments/${id}`, 'PUT', {
        status: 'picked_up',
        picked_up_at: new Date(pickUpDate).toISOString(),
      });
      setShowPickUpDialog(false);
      await loadDetail();
    } catch (e) {
      alert('操作失败: ' + (e as Error).message);
    } finally {
      setPickUpSaving(false);
    }
  };

  // Open logistics dialog with pre-filled data
  const handleOpenLogistics = () => {
    if (shipment) {
      setLogisticsForm({
        ship_date: shipment.ship_date || '',
        ship_method: shipment.ship_method || '',
        freight_pieces: shipment.freight_pieces ? String(shipment.freight_pieces) : String(shipment.total_boxes || ''),
        chargeable_weight: shipment.chargeable_weight || '',
        freight_cost_name: shipment.freight_cost_name || '',
        freight_amount: shipment.freight_amount || '',
        freight_currency: shipment.freight_currency || 'CNY',
        freight_unit_price: shipment.freight_unit_price || '',
        freight_zipcode: shipment.freight_zipcode || '',
        warehouse_code: shipment.warehouse_code || '',
        freight_remark: shipment.freight_remark || '',
      });
    }
    setLogisticsOpen(true);
  };

  // Save logistics cost only (does NOT change status)
  const handleSaveLogistics = async () => {
    setLogisticsSaving(true);
    try {
      await apiCall(`/api/fba-shipments/${id}`, 'PUT', {
        ...logisticsForm,
        freight_pieces: logisticsForm.freight_pieces ? Number(logisticsForm.freight_pieces) : null,
        chargeable_weight: logisticsForm.chargeable_weight || null,
        freight_amount: logisticsForm.freight_amount || null,
        freight_unit_price: logisticsForm.freight_unit_price || null,
      });
      setLogisticsOpen(false);
      await loadDetail();
    } catch (e) {
      alert('保存失败: ' + (e as Error).message);
    } finally {
      setLogisticsSaving(false);
    }
  };

  // Set status to arrived
  const handleSetArrived = async () => {
    if (!arrivedDate) { alert('请填写到达日期'); return; }
    setStatusSaving(true);
    try {
      await apiCall(`/api/fba-shipments/${id}`, 'PUT', {
        status: 'arrived',
        arrived_at: new Date(arrivedDate).toISOString(),
      });
      setArrivedOpen(false);
      setArrivedDate('');
      await loadDetail();
    } catch (e) {
      alert('操作失败: ' + (e as Error).message);
    } finally {
      setStatusSaving(false);
    }
  };

  // Set status to warehoused
  const handleSetWarehoused = async () => {
    if (!confirm('确认此发货单已入仓（已入亚马逊仓库）？')) return;
    setStatusSaving(true);
    try {
      await apiCall(`/api/fba-shipments/${id}`, 'PUT', { status: 'warehoused' });
      await loadDetail();
    } catch (e) {
      alert('操作失败: ' + (e as Error).message);
    } finally {
      setStatusSaving(false);
    }
  };

  // Save logistics cost only (without changing status)
  const handleUpdateLogistics = async () => {
    setLogisticsSaving(true);
    try {
      await apiCall(`/api/fba-shipments/${id}`, 'PUT', {
        ...logisticsForm,
        freight_pieces: logisticsForm.freight_pieces ? Number(logisticsForm.freight_pieces) : null,
        chargeable_weight: logisticsForm.chargeable_weight || null,
        freight_amount: logisticsForm.freight_amount || null,
        freight_unit_price: logisticsForm.freight_unit_price || null,
      });
      setLogisticsOpen(false);
      await loadDetail();
    } catch (e) {
      alert('保存失败: ' + (e as Error).message);
    } finally {
      setLogisticsSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  if (!shipment) {
    return <div className="text-center py-12 text-muted-foreground">发货计划不存在</div>;
  }

  const items = shipment.items || [];
  const mappedItems = items.filter((i: FbaShipmentItem) => i.mapping_status === 'mapped');
  const unmappedItems = items.filter((i: FbaShipmentItem) => i.mapping_status !== 'mapped');
  const boxes = shipment.boxes || [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.push('/fba-shipments')}>
          <ArrowLeft className="h-4 w-4 mr-1" />返回
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{shipment.plan_name}</h1>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[shipment.status]?.color}`}>
              {statusLabels[shipment.status]?.text}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            发货单号: {shipment.shipment_no} | 店铺: {shipment.shop?.name || '-'} | 商品数: {shipment.total_items} | 箱数: {shipment.total_boxes}
            {shipment.total_weight_kg && ` | 总重量: ${shipment.total_weight_kg}kg / ${shipment.total_weight_lb}lb`}
          </p>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        {!isLocked && (
          <>
            <Button variant="outline" size="sm" onClick={() => { setEditingBoxId(null); setBoxForm({ box_no: '', weight_kg: '', length_cm: '', width_cm: '', height_cm: '' }); setBoxItems({}); setBoxOpen(true); }}>
              <Plus className="h-4 w-4 mr-1" />添加装箱数据
            </Button>
            <Button variant="outline" size="sm" onClick={handleGenerate} disabled={generating || items.length === 0}>
              {generating ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />生成中...</> : <><FileSpreadsheet className="h-4 w-4 mr-1" />生成发货文件</>}
            </Button>
            <Button variant="outline" size="sm" onClick={handleOpenInvoice} disabled={boxes.length === 0}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />生成发票
            </Button>
            {shipment.status === 'boxed' && (
              <Button variant="default" size="sm" onClick={handleConfirmPickUp} className="bg-amber-600 hover:bg-amber-700">
                <Package className="h-4 w-4 mr-1" />确认提货
              </Button>
            )}
          </>
        )}
        {isLocked && (
          <>
            <Button variant="outline" size="sm" onClick={handleOpenLogistics}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />货代成本
            </Button>
            {shipment.status === 'picked_up' && (
              <Button variant="default" size="sm" onClick={() => setArrivedOpen(true)} className="bg-purple-600 hover:bg-purple-700">
                <CheckCircle2 className="h-4 w-4 mr-1" />确认到达
              </Button>
            )}
            {shipment.status === 'arrived' && (
              <Button variant="default" size="sm" onClick={handleSetWarehoused} disabled={statusSaving} className="bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="h-4 w-4 mr-1" />确认入仓
              </Button>
            )}
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        <button
          onClick={() => setActiveTab('items')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'items' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
        >
          <Package className="h-4 w-4" />发货明细 ({mappedItems.length})
        </button>
        {unmappedItems.length > 0 && (
          <button
            onClick={() => setActiveTab('unmapped')}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'unmapped' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            <AlertTriangle className="h-4 w-4" />未映射SKU ({unmappedItems.length})
          </button>
        )}
        <button
          onClick={() => setActiveTab('boxes')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'boxes' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
        >
          <Box className="h-4 w-4" />装箱信息 ({boxes.length})
        </button>
        <button
          onClick={() => setActiveTab('files')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'files' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
        >
          <FileSpreadsheet className="h-4 w-4" />发货文件 ({generatedFiles.length})
        </button>
      </div>

      {/* Tab content */}
      {activeTab === 'items' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {!isLocked && (
              <>
                <Button variant="outline" size="sm" onClick={handleOpenBatchEdit}>
                  <Pencil className="h-4 w-4 mr-1" />编辑发货数量
                </Button>
                <Button variant="outline" size="sm" onClick={handleOpenAddProduct}>
                  <Plus className="h-4 w-4 mr-1" />添加产品
                </Button>
              </>
            )}
            {isLocked && (
              <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">已提货，基础信息已锁定</span>
            )}
            <Button
              variant={showUnpackedOnly ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowUnpackedOnly(!showUnpackedOnly)}
            >
              <Filter className="h-4 w-4 mr-1" />{showUnpackedOnly ? '显示全部' : '未装箱完成'}
            </Button>
          </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b border-border">
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">No.</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">FNSKU</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">店铺SKU</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">原产品SKU</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">产品名称</th>
                <th className="py-2 px-3 text-right font-medium text-muted-foreground">发货量</th>
                <th className="py-2 px-3 text-right font-medium text-muted-foreground">已装箱</th>
                <th className="py-2 px-3 text-right font-medium text-muted-foreground">未装箱</th>
                <th className="py-2 px-3 text-right font-medium text-muted-foreground">单箱数量</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">包装盒</th>
                <th className="py-2 px-3 text-left font-medium text-muted-foreground">映射</th>
                <th className="py-2 px-3 text-center font-medium text-muted-foreground">操作</th>
              </tr>
            </thead>
            <tbody>
              {mappedItems.filter((item: FbaShipmentItem) => {
                if (!showUnpackedOnly) return true;
                const packed = packedQtyMap[item.id] || 0;
                return packed < item.actual_qty;
              }).map((item: FbaShipmentItem) => {
                const packed = packedQtyMap[item.id] || 0;
                const unboxed = item.actual_qty - packed;
                const isFullyPacked = unboxed <= 0;
                return (
                <tr key={item.id} className={`border-b border-border/50 hover:bg-muted/20 ${item.mapping_status === 'failed' ? 'bg-red-50' : ''} ${isFullyPacked ? 'bg-emerald-50/50' : ''}`}>
                  <td className="py-1.5 px-3 text-xs text-muted-foreground">{item.sort_order}</td>
                  <td className="py-1.5 px-3 font-mono text-xs">{item.fnsku || '-'}</td>
                  <td className="py-1.5 px-3 font-mono text-xs">{item.merchant_sku}</td>
                  <td className="py-1.5 px-3 font-mono text-xs">
                    {item.original_sku || '-'}
                    {item.mapping_status === 'failed' && <span className="ml-1 text-red-600">未匹配</span>}
                  </td>
                  <td className="py-1.5 px-3">{item.product_name || '-'}</td>
                  <td className="py-1.5 px-3 text-right font-mono">
                    {editingItemId === item.id ? (
                      <input
                        type="number"
                        className="w-16 rounded border border-border px-1 py-0.5 text-right text-sm"
                        value={editingQty}
                        onChange={(e) => setEditingQty(parseInt(e.target.value) || 0)}
                        autoFocus
                      />
                    ) : item.actual_qty}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono">{packed}</td>
                  <td className="py-1.5 px-3 text-right font-mono">
                    {isFullyPacked ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />已装箱
                      </span>
                    ) : (
                      <span className={unboxed <= (item.units_per_box || 0) ? 'text-orange-600 font-medium' : ''}>{unboxed}</span>
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono">{item.units_per_box || '-'}</td>
                  <td className="py-1.5 px-3">{item.package_box_name || item.package_type || '-'}</td>
                  <td className="py-1.5 px-3">
                    <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-xs ${item.mapping_status === 'mapped' ? 'bg-emerald-100 text-emerald-700' : item.mapping_status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'}`}>
                      {item.mapping_status === 'mapped' ? '已映射' : item.mapping_status === 'failed' ? '失败' : '待处理'}
                    </span>
                  </td>
                  <td className="py-1.5 px-3 text-center">
                    {editingItemId === item.id ? (
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleSaveItemQty}>
                          <Save className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setEditingItemId(null)}>
                          取消
                        </Button>
                      </div>
                    ) : (
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleEditItemQty(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
      )}

      {activeTab === 'unmapped' && (
        <div className="space-y-3">
          {unmappedItems.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              所有SKU均已映射
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 sticky top-0 z-10">
                  <tr className="border-b border-border">
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">No.</th>
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">店铺SKU</th>
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">产品名称</th>
                    <th className="py-2 px-3 text-right font-medium text-muted-foreground">发货量</th>
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">状态</th>
                    <th className="py-2 px-3 text-center font-medium text-muted-foreground">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {unmappedItems.map((item: FbaShipmentItem) => (
                    <tr key={item.id} className="border-b border-border/50 hover:bg-muted/20 bg-orange-50/30">
                      <td className="py-1.5 px-3 text-xs text-muted-foreground">{item.sort_order}</td>
                      <td className="py-1.5 px-3 font-mono text-xs">{item.merchant_sku}</td>
                      <td className="py-1.5 px-3">{item.product_name || '-'}</td>
                      <td className="py-1.5 px-3 text-right font-mono">{item.actual_qty}</td>
                      <td className="py-1.5 px-3">
                        <span className="inline-flex items-center rounded-full bg-orange-100 px-1.5 py-0.5 text-xs text-orange-700">
                          {item.mapping_status === 'failed' ? '未匹配' : '待处理'}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleOpenRemap(item)}>
                            <Search className="h-3.5 w-3.5 mr-1" />匹配
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 text-red-600 hover:text-red-700" onClick={() => handleDeleteItem(item.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'boxes' && (
        <div className="space-y-3">
          {boxes.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              暂无装箱数据，点击「添加装箱数据」开始
            </div>
          ) : (
            boxes.map((box: FbaShipmentBox) => (
              <div key={box.id} className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-medium">{box.box_no}</span>
                  <div className="flex items-center gap-1">
                    {!isLocked && (
                      <>
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleEditBox(box)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />编辑
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => { handleCopyBox(box); setBoxOpen(true); }}>
                          <Copy className="h-3.5 w-3.5 mr-1" />复制
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleOpenMultiCopy(box)}>
                          <Layers className="h-3.5 w-3.5 mr-1" />复制多箱
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 text-red-600 hover:text-red-700" onClick={() => handleDeleteBox(box.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground">重量</span>
                    <p>{box.weight_kg}kg = {box.weight_lb}lb</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">尺寸(cm)</span>
                    <p>{box.length_cm} x {box.width_cm} x {box.height_cm}</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">尺寸(in)</span>
                    <p>{box.length_in} x {box.width_in} x {box.height_in}</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">体积</span>
                    <p>{box.volume_cm3}cm3 / {box.volume_in3}in3</p>
                  </div>
                </div>
                {box.items && box.items.length > 0 && (
                  <div className="mt-2 text-xs text-muted-foreground border-t border-border pt-2">
                    箱内商品: {box.items.map((bi, idx) => (
                      <span key={idx}>{idx > 0 ? ', ' : ''}{bi.merchant_sku} ({bi.original_sku || '-'}) x{bi.quantity}</span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'files' && (
        <div className="space-y-3">
          {generatedFiles.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              暂无生成文件，点击「生成发货文件」创建
            </div>
          ) : (
            <div className="rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="border-b border-border">
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">文件名</th>
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">用途</th>
                    <th className="py-2 px-3 text-left font-medium text-muted-foreground">大小</th>
                    <th className="py-2 px-3 text-right font-medium text-muted-foreground">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {generatedFiles.map((file) => (
                    <tr key={file.name} className="border-b border-border/50 hover:bg-muted/20">
                      <td className="py-2 px-3 font-mono text-xs">{file.name}</td>
                      <td className="py-2 px-3">
                        {file.type === 'amazon' ? '亚马逊上传' : file.type === 'jushuitan' ? '聚水潭上传' : file.type === 'invoice' ? '海运发票' : '标签组'}
                      </td>
                      <td className="py-2 px-3 text-xs">{(file.size / 1024).toFixed(1)} KB</td>
                      <td className="py-2 px-3 text-right">
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setPreviewFile(file)}>
                          <Eye className="h-3.5 w-3.5 mr-1" />预览
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => handleDownload(file)}>
                          <Download className="h-3.5 w-3.5 mr-1" />下载
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Box Dialog */}
      <Dialog open={boxOpen} onOpenChange={(open) => { setBoxOpen(open); if (!open) setEditingBoxId(null); }}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle>{editingBoxId ? '编辑装箱数据' : '添加装箱数据'}</DialogTitle>
              {shipment.boxes && shipment.boxes.length > 0 && (
                <Button variant="outline" size="sm" onClick={handleCopyLastBox}>
                  <Copy className="h-4 w-4 mr-1" />复制上一箱
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium mb-1 block">箱号</label>
                <input value={boxForm.box_no} onChange={(e) => setBoxForm({ ...boxForm, box_no: e.target.value })} placeholder="如 Box-1" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">重量 (kg)</label>
                <input type="number" step="0.01" value={boxForm.weight_kg} onChange={(e) => setBoxForm({ ...boxForm, weight_kg: e.target.value })} placeholder="如 12.5" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">长 (cm)</label>
                <input type="number" step="0.01" value={boxForm.length_cm} onChange={(e) => setBoxForm({ ...boxForm, length_cm: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">宽 (cm)</label>
                <input type="number" step="0.01" value={boxForm.width_cm} onChange={(e) => setBoxForm({ ...boxForm, width_cm: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">高 (cm)</label>
                <input type="number" step="0.01" value={boxForm.height_cm} onChange={(e) => setBoxForm({ ...boxForm, height_cm: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium block">勾选本箱包含的商品</label>
                <span className="text-xs text-muted-foreground">
                  已选 {Object.keys(boxItems).filter((k) => boxItems[k] > 0).length} / {mappedItems.filter((item) => (packedQtyMap[item.id] || 0) < item.actual_qty).length}
                </span>
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-border relative">
                <table className="w-full text-sm">
                  <thead className="bg-muted/80 sticky top-0 z-20 shadow-sm">
                    <tr className="border-b border-border">
                      <th className="py-1.5 px-2 text-center font-medium text-muted-foreground w-10">
                        <Checkbox
                          checked={mappedItems.length > 0 && mappedItems.filter((item) => (packedQtyMap[item.id] || 0) < item.actual_qty).every((item) => boxItems[item.id] !== undefined && boxItems[item.id] > 0)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              // Select all available items
                              const next = { ...boxItems };
                              for (const item of mappedItems) {
                                const packed = packedQtyMap[item.id] || 0;
                                const remaining = item.actual_qty - packed;
                                if (remaining > 0) {
                                  next[item.id] = Math.min(item.units_per_box || remaining, remaining);
                                }
                              }
                              setBoxItems(next);
                            } else {
                              // Uncheck all
                              setBoxItems({});
                            }
                          }}
                        />
                      </th>
                      <th className="py-1.5 px-2 text-left font-medium text-muted-foreground">店铺SKU</th>
                      <th className="py-1.5 px-2 text-left font-medium text-muted-foreground">产品名称</th>
                      <th className="py-1.5 px-2 text-right font-medium text-muted-foreground">发货量</th>
                      <th className="py-1.5 px-2 text-right font-medium text-muted-foreground">已装</th>
                      <th className="py-1.5 px-2 text-right font-medium text-muted-foreground">本箱数量</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mappedItems.map((item) => {
                      const packed = packedQtyMap[item.id] || 0;
                      const remaining = item.actual_qty - packed;
                      const isFullyPacked = remaining <= 0;
                      const isChecked = boxItems[item.id] !== undefined && boxItems[item.id] > 0;
                      return (
                        <tr key={item.id} className={`border-b border-border/50 ${isFullyPacked ? 'opacity-50' : ''}`}>
                          <td className="py-1 px-2 text-center">
                            <Checkbox
                              checked={isChecked}
                              disabled={isFullyPacked}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  // Default to units_per_box, capped by remaining
                                  const defaultQty = Math.min(item.units_per_box || remaining, remaining);
                                  setBoxItems({ ...boxItems, [item.id]: defaultQty });
                                } else {
                                  const next = { ...boxItems };
                                  delete next[item.id];
                                  setBoxItems(next);
                                }
                              }}
                            />
                          </td>
                          <td className="py-1 px-2 font-mono text-xs">{item.merchant_sku}</td>
                          <td className="py-1 px-2 text-xs truncate max-w-32">{item.product_name || '-'}</td>
                          <td className="py-1 px-2 text-right text-xs">{item.actual_qty}</td>
                          <td className="py-1 px-2 text-right text-xs">
                            <span className={isFullyPacked ? 'text-emerald-600 font-medium' : 'text-muted-foreground'}>
                              {packed}{isFullyPacked ? ' (已装完)' : ''}
                            </span>
                          </td>
                          <td className="py-1 px-2 text-right">
                            {isChecked ? (
                              <input
                                type="number"
                                min="1"
                                max={remaining}
                                value={boxItems[item.id]}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  const capped = Math.min(val, remaining);
                                  setBoxItems({ ...boxItems, [item.id]: capped });
                                }}
                                className="h-7 w-16 rounded border border-input bg-background px-2 text-xs text-right"
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {mappedItems.every((item) => (packedQtyMap[item.id] || 0) >= item.actual_qty) && mappedItems.length > 0 && (
                <p className="text-xs text-amber-600">所有商品已装箱完毕，无需再添加箱子</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBoxOpen(false)}>取消</Button>
            <Button onClick={handleSaveBox} disabled={savingBox || !boxForm.box_no || !boxForm.weight_kg}>
              {savingBox ? '保存中...' : editingBoxId ? '保存修改' : '确认保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Multi-Copy Dialog */}
      <Dialog open={multiCopyOpen} onOpenChange={setMultiCopyOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>复制多箱</DialogTitle>
          </DialogHeader>
          {multiCopySource && (() => {
            const maxCopies = calcMaxCopies(multiCopySource);
            return (
              <div className="space-y-4 py-2">
                {/* Source box info (read-only) */}
                <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
                  <p className="text-sm font-medium">源箱: {multiCopySource.box_no}</p>
                  <div className="grid grid-cols-4 gap-2 text-xs text-muted-foreground">
                    <div>重量: {multiCopySource.weight_kg}kg</div>
                    <div>长: {multiCopySource.length_cm}cm</div>
                    <div>宽: {multiCopySource.width_cm}cm</div>
                    <div>高: {multiCopySource.height_cm}cm</div>
                  </div>
                  {multiCopySource.items && multiCopySource.items.length > 0 && (
                    <div className="text-xs text-muted-foreground border-t border-border pt-1">
                      箱内商品: {multiCopySource.items.map((bi, idx) => (
                        <span key={idx}>{idx > 0 ? ', ' : ''}{bi.merchant_sku} x{bi.quantity}</span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Copy count */}
                <div>
                  <label className="text-sm font-medium mb-1 block">复制数量 (最多 {maxCopies} 箱)</label>
                  <input
                    type="number"
                    min="1"
                    max={maxCopies}
                    value={multiCopyCount}
                    onChange={(e) => handleMultiCopyCountChange(parseInt(e.target.value) || 1)}
                    className="h-9 w-24 rounded-lg border border-input bg-background px-3 text-sm"
                  />
                  {maxCopies === 0 && (
                    <p className="mt-1 text-xs text-red-600">剩余发货数量不足，无法复制</p>
                  )}
                  {multiCopyCount > 0 && multiCopySource.items && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      每箱商品: {multiCopySource.items.map((bi, idx) => (
                        <span key={idx}>{idx > 0 ? ', ' : ''}{bi.merchant_sku} x{bi.quantity}</span>
                      ))}
                    </p>
                  )}
                </div>

                {/* Box numbers */}
                <div>
                  <label className="text-sm font-medium mb-1 block">箱号 (每行一个)</label>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {multiCopyBoxNos.map((bn, i) => (
                      <input
                        key={i}
                        value={bn}
                        onChange={(e) => {
                          const next = [...multiCopyBoxNos];
                          next[i] = e.target.value;
                          setMultiCopyBoxNos(next);
                        }}
                        placeholder={`箱号 ${i + 1}`}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                      />
                    ))}
                  </div>
                </div>

                {maxCopies > 0 && multiCopyCount > maxCopies && (
                  <p className="text-xs text-red-600">复制数量超过最大可用数量 ({maxCopies} 箱)</p>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMultiCopyOpen(false)}>取消</Button>
            <Button onClick={handleSaveMultiCopy} disabled={multiCopySaving || multiCopyCount <= 0 || !multiCopySource}>
              {multiCopySaving ? '复制中...' : `复制 ${multiCopyCount} 箱`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Edit Items Dialog */}
      <Dialog open={batchEditOpen} onOpenChange={(open) => !open && setBatchEditOpen(false)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>编辑发货数量</DialogTitle>
          </DialogHeader>
          <div className="py-2 text-sm text-muted-foreground">
            修改本次发货计划中各商品的发货数量，仅显示有变化的行会高亮。
          </div>
          <div className="overflow-x-auto rounded-lg border border-border max-h-[50vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 sticky top-0 z-10">
                <tr className="border-b border-border">
                  <th className="py-2 px-3 text-left font-medium text-muted-foreground">店铺SKU</th>
                  <th className="py-2 px-3 text-left font-medium text-muted-foreground">产品名称</th>
                  <th className="py-2 px-3 text-right font-medium text-muted-foreground">原数量</th>
                  <th className="py-2 px-3 text-right font-medium text-muted-foreground">新数量</th>
                </tr>
              </thead>
              <tbody>
                {mappedItems.map((item: FbaShipmentItem) => {
                  const changed = batchEditItems[item.id] !== item.actual_qty;
                  return (
                    <tr key={item.id} className={`border-b border-border/50 ${changed ? 'bg-amber-50' : ''}`}>
                      <td className="py-1.5 px-3 font-mono text-xs">{item.merchant_sku}</td>
                      <td className="py-1.5 px-3 text-xs">{item.product_name || '-'}</td>
                      <td className="py-1.5 px-3 text-right font-mono text-xs text-muted-foreground">{item.actual_qty}</td>
                      <td className="py-1.5 px-3 text-right">
                        <input
                          type="number"
                          className="w-20 rounded border border-border px-1 py-0.5 text-right text-sm"
                          value={batchEditItems[item.id] ?? item.actual_qty}
                          onChange={(e) => setBatchEditItems({ ...batchEditItems, [item.id]: parseInt(e.target.value) || 0 })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchEditOpen(false)}>取消</Button>
            <Button onClick={handleSaveBatchEdit} disabled={batchEditSaving}>
              {batchEditSaving ? '保存中...' : '保存修改'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remap Unmapped SKU Dialog */}
      <Dialog open={remapOpen} onOpenChange={(open) => !open && setRemapOpen(false)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>匹配产品规格</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">搜索产品规格</label>
              <Input
                value={remapSearch}
                onChange={(e) => {
                  setRemapSearch(e.target.value);
                  searchVariants(e.target.value, setRemapResults);
                }}
                placeholder="输入产品名称、SKU、颜色、尺码搜索..."
                className="w-full"
                autoFocus
              />
            </div>
            <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
              {remapResults.length === 0 ? (
                <div className="flex h-20 items-center justify-center text-sm text-muted-foreground">
                  {remapSearch ? '未找到匹配的产品规格' : '请输入关键词搜索'}
                </div>
              ) : (
                remapResults.map((r) => (
                  <label
                    key={r.variant_id}
                    className={`flex cursor-pointer items-center gap-2 border-b border-border/50 px-3 py-2 text-sm hover:bg-muted/30 last:border-0 ${remapSelected === r.variant_id ? 'bg-primary/10' : ''}`}
                  >
                    <input
                      type="radio"
                      checked={remapSelected === r.variant_id}
                      onChange={() => setRemapSelected(r.variant_id)}
                      className="h-4 w-4"
                    />
                    <span className="flex-1">{r.label}</span>
                  </label>
                ))
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemapOpen(false)}>取消</Button>
            <Button onClick={handleSaveRemap} disabled={remapSaving || !remapSelected}>
              {remapSaving ? '保存中...' : '确认匹配'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Add Product Dialog */}
      <Dialog open={addProductOpen} onOpenChange={(open) => !open && setAddProductOpen(false)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>添加发货产品</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">搜索选择产品规格</label>
              <Input
                value={addProductSearch}
                onChange={(e) => {
                  setAddProductSearch(e.target.value);
                  searchVariants(e.target.value, setAddProductResults);
                }}
                placeholder="输入产品名称、SKU、颜色、尺码搜索..."
                className="w-full"
                autoFocus
              />
            </div>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-border">
              {addProductResults.length === 0 ? (
                <div className="flex h-16 items-center justify-center text-sm text-muted-foreground">
                  {addProductSearch ? '未找到匹配的产品规格' : '请输入关键词搜索'}
                </div>
              ) : (
                addProductResults.map((r) => (
                  <label
                    key={r.variant_id}
                    className={`flex cursor-pointer items-center gap-2 border-b border-border/50 px-3 py-2 text-sm hover:bg-muted/30 last:border-0 ${addProductSelected === r.variant_id ? 'bg-primary/10' : ''}`}
                  >
                    <input
                      type="radio"
                      checked={addProductSelected === r.variant_id}
                      onChange={() => handleSelectVariant(r.variant_id)}
                      className="h-4 w-4"
                    />
                    <span className="flex-1">{r.label}</span>
                  </label>
                ))
              )}
            </div>
            {addProductSelected && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                <div>
                  <label className="text-sm font-medium mb-1 block">店铺SKU</label>
                  <Input
                    value={addProductForm.merchant_sku}
                    onChange={(e) => setAddProductForm({ ...addProductForm, merchant_sku: e.target.value })}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">发货数量</label>
                  <Input
                    type="number"
                    value={addProductForm.actual_qty}
                    onChange={(e) => setAddProductForm({ ...addProductForm, actual_qty: parseInt(e.target.value) || 0 })}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">单箱数量</label>
                  <Input
                    type="number"
                    value={addProductForm.units_per_box}
                    onChange={(e) => setAddProductForm({ ...addProductForm, units_per_box: parseInt(e.target.value) || 0 })}
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddProductOpen(false)}>取消</Button>
            <Button onClick={handleSaveAddProduct} disabled={addProductSaving || !addProductSelected}>
              {addProductSaving ? '添加中...' : '确认添加'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* File Preview Dialog */}
      <Dialog open={!!previewFile} onOpenChange={(open) => !open && setPreviewFile(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{previewFile?.name}</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr className="border-b border-border">
                  {previewFile?.preview?.[0] && Object.keys(previewFile.preview[0]).map((key) => (
                    <th key={key} className="py-2 px-3 text-left font-medium text-muted-foreground">{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewFile?.preview?.map((row, idx) => (
                  <tr key={idx} className="border-b border-border/50">
                    {Object.values(row).map((val, vidx) => (
                      <td key={vidx} className="py-1.5 px-3 font-mono text-xs">{String(val)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 text-xs text-muted-foreground">仅显示前 {Math.min(previewFile?.preview?.length || 0, 20)} 行预览</div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewFile(null)}>关闭</Button>
            {previewFile && <Button onClick={() => handleDownload(previewFile)}><Download className="h-4 w-4 mr-1" />下载</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invoice Dialog */}
      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90vh] flex flex-col overflow-hidden gap-0 p-0">
          <DialogHeader className="px-6 py-4 border-b border-border shrink-0">
            <DialogTitle>生成海运发票</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {/* Header info */}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-sm font-medium mb-1 block">派送地址</label>
                <textarea value={invoiceHeader.address} onChange={(e) => setInvoiceHeader({ ...invoiceHeader, address: e.target.value })} placeholder="如: SMF3 - Stockton, CA US" rows={2} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Amazon Reference</label>
                <input value={invoiceHeader.amazonRef} onChange={(e) => setInvoiceHeader({ ...invoiceHeader, amazonRef: e.target.value })} placeholder="如: 2Z9NYDVB" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">FBA ID</label>
                <input value={invoiceHeader.fbaId} onChange={(e) => setInvoiceHeader({ ...invoiceHeader, fbaId: e.target.value })} placeholder="如: FBA19P7T6KGP" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">仓库代码</label>
                <input value={invoiceSummary.warehouseCode} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, warehouseCode: e.target.value })} placeholder="如: SMF3" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <div className="text-sm font-medium mb-2">汇总信息</div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-xs text-muted-foreground">总箱数</label>
                  <input value={invoiceSummary.totalBoxes} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, totalBoxes: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">总数量</label>
                  <input value={invoiceSummary.totalQty} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, totalQty: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">申报总价USD</label>
                  <input value={invoiceSummary.totalValue} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, totalValue: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">总净重(kg)</label>
                  <input value={invoiceSummary.totalNetWeight} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, totalNetWeight: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">总毛重(kg)</label>
                  <input value={invoiceSummary.totalGrossWeight} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, totalGrossWeight: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">CBM</label>
                  <input value={invoiceSummary.cbm} onChange={(e) => setInvoiceSummary({ ...invoiceSummary, cbm: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">箱号</label>
                  <div className="text-xs text-muted-foreground mt-1.5">{invoiceBoxIds.length} 个</div>
                </div>
              </div>
            </div>

            {/* Product cards */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">产品明细</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setBatchOpen(!batchOpen)}>
                    <CopyCheck className="h-3.5 w-3.5 mr-1" />批量填写
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleAddInvoiceProduct}>
                    <Plus className="h-3.5 w-3.5 mr-1" />添加产品
                  </Button>
                </div>
              </div>

              {/* Batch fill panel */}
              {batchOpen && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
                  <div className="text-xs font-medium text-primary">批量填写（填写后点击「应用到所有产品」，仅覆盖已填写的字段）</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-muted-foreground mb-0.5 block">海关编码</label>
                      <input value={invoiceBatch.hsCode} onChange={(e) => setInvoiceBatch({ ...invoiceBatch, hsCode: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" placeholder="如 6114.20" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-0.5 block">品牌类型</label>
                      <input value={invoiceBatch.brandType} onChange={(e) => setInvoiceBatch({ ...invoiceBatch, brandType: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" placeholder="如 1" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-0.5 block">材料成分</label>
                      <input value={invoiceBatch.material} onChange={(e) => setInvoiceBatch({ ...invoiceBatch, material: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" placeholder="如 100% Polyester" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-0.5 block">用途</label>
                      <input value={invoiceBatch.purpose} onChange={(e) => setInvoiceBatch({ ...invoiceBatch, purpose: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" placeholder="如 Dancing" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-0.5 block">是否带电</label>
                      <input value={invoiceBatch.hasBattery} onChange={(e) => setInvoiceBatch({ ...invoiceBatch, hasBattery: e.target.value })} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" placeholder="如 否" />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => { setInvoiceBatch({ hsCode: '', brandType: '', material: '', purpose: '', hasBattery: '' }); }}>清空</Button>
                    <Button size="sm" onClick={handleApplyBatch} disabled={invoiceProducts.length === 0}>应用到所有产品（{invoiceProducts.length}）</Button>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                {invoiceProducts.map((p, idx) => (
                  <div key={idx} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">产品 {idx + 1}</span>
                      <button onClick={() => handleRemoveInvoiceProduct(idx)} className="text-red-500 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">中文品名</label>
                        <input value={p.nameCn} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], nameCn: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">英文品名</label>
                        <input value={p.nameEn} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], nameEn: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">海关编码</label>
                        <input value={p.hsCode} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], hsCode: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">申报单价</label>
                        <input value={p.unitPrice} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], unitPrice: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">品牌类型</label>
                        <input value={p.brandType} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], brandType: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">型号</label>
                        <input value={p.model} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], model: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">材料成分</label>
                        <input value={p.material} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], material: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">用途</label>
                        <input value={p.purpose} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], purpose: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">是否带电</label>
                        <input value={p.hasBattery} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], hasBattery: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-0.5 block">采购货值</label>
                        <input value={p.purchaseValue} onChange={(e) => { const arr = [...invoiceProducts]; arr[idx] = { ...arr[idx], purchaseValue: e.target.value }; setInvoiceProducts(arr); }} className="h-8 w-full rounded border border-input bg-background px-2 text-xs" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">已自动预填产品名称和汇总数据，其余字段请手动填写</div>
            </div>
          </div>
          <DialogFooter className="px-6 py-4 border-t border-border shrink-0">
            <Button variant="outline" onClick={() => setInvoiceOpen(false)}>取消</Button>
            <Button onClick={handleGenerateInvoice} disabled={invoiceGenerating || invoiceProducts.length === 0}>
              {invoiceGenerating ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />生成中...</> : <><FileSpreadsheet className="h-4 w-4 mr-1" />生成发票</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pick up date dialog */}
      <Dialog open={showPickUpDialog} onOpenChange={(open) => !open && setShowPickUpDialog(false)}>
        <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>确认提货</DialogTitle>
            <DialogDescription>请选择提货日期（不能超过今天）</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <input
              type="date"
              value={pickUpDate}
              max={new Date().toISOString().split('T')[0]}
              onChange={(e) => setPickUpDate(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPickUpDialog(false)}>取消</Button>
            <Button onClick={handlePickUpSubmit} disabled={pickUpSaving || !pickUpDate}>
              {pickUpSaving ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />处理中...</> : '确认提货'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Logistics cost dialog */}
      <Dialog open={logisticsOpen} onOpenChange={(open) => !open && setLogisticsOpen(false)}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0" onInteractOutside={(e) => e.preventDefault()}>
          <div className="px-6 py-4 border-b border-border shrink-0">
            <DialogTitle>货代成本信息</DialogTitle>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">发货日期</label>
                <input type="date" value={logisticsForm.ship_date} onChange={(e) => setLogisticsForm({ ...logisticsForm, ship_date: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">发货方式</label>
                <input value={logisticsForm.ship_method} placeholder="如：美森正班卡派" onChange={(e) => setLogisticsForm({ ...logisticsForm, ship_method: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">件数</label>
                <input type="number" value={logisticsForm.freight_pieces} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_pieces: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">计费重 (kg)</label>
                <input type="number" step="0.01" value={logisticsForm.chargeable_weight} onChange={(e) => setLogisticsForm({ ...logisticsForm, chargeable_weight: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">费用名</label>
                <input value={logisticsForm.freight_cost_name} placeholder="如：海运费" onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_cost_name: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">金额</label>
                <input type="number" step="0.01" value={logisticsForm.freight_amount} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_amount: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">币制</label>
                <select value={logisticsForm.freight_currency} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_currency: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">单价</label>
                <input type="number" step="0.01" value={logisticsForm.freight_unit_price} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_unit_price: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">邮编</label>
                <input value={logisticsForm.freight_zipcode} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_zipcode: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium">仓库代码</label>
                <input value={logisticsForm.warehouse_code} placeholder="如：SMF3" onChange={(e) => setLogisticsForm({ ...logisticsForm, warehouse_code: e.target.value })}
                  className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">备注</label>
              <textarea value={logisticsForm.freight_remark} rows={2} onChange={(e) => setLogisticsForm({ ...logisticsForm, freight_remark: e.target.value })}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
            </div>
          </div>
          <DialogFooter className="px-6 py-4 border-t border-border shrink-0">
            <Button variant="outline" onClick={() => setLogisticsOpen(false)}>取消</Button>
            <Button onClick={handleSaveLogistics} disabled={logisticsSaving}>
              {logisticsSaving ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />保存中...</> : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Arrived dialog */}
      <Dialog open={arrivedOpen} onOpenChange={(open) => !open && setArrivedOpen(false)}>
        <DialogContent className="max-w-md" onInteractOutside={(e) => e.preventDefault()}>
          <DialogTitle>确认到达</DialogTitle>
          <div className="space-y-4 py-4">
            <p className="text-sm text-muted-foreground">确认此发货单已到达境外目的地？请填写到达日期：</p>
            <div>
              <label className="text-sm font-medium">到达日期</label>
              <input type="date" value={arrivedDate} onChange={(e) => setArrivedDate(e.target.value)}
                className="mt-1 w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArrivedOpen(false)}>取消</Button>
            <Button onClick={handleSetArrived} disabled={statusSaving} className="bg-purple-600 hover:bg-purple-700">
              {statusSaving ? <><RefreshCw className="h-4 w-4 mr-1 animate-spin" />处理中...</> : '确认到达'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
