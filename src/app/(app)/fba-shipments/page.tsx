'use client';

import { useState, useEffect, useRef } from 'react';
import { Truck, Plus, Upload, FileDown, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td } from '@/components/layout/data-table';
import type { FbaShipment, Store } from '@/lib/types';

const statusLabels: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'bg-gray-100 text-gray-600' },
  boxed: { text: '已装箱', color: 'bg-blue-100 text-blue-700' },
  generated: { text: '已生成文件', color: 'bg-emerald-100 text-emerald-700' },
  shipped: { text: '已发货', color: 'bg-purple-100 text-purple-700' },
};

export default function FbaShipmentsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [stores, setStores] = useState<Store[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedStore, setSelectedStore] = useState('');
  const [planName, setPlanName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ stores: Store[] }>('/api/options', 'GET');
      if (res.success && res.data) {
        setStores(res.data.stores || []);
      }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<FbaShipment>('/api/fba-shipments', {
    search,
    status: statusFilter,
  });

  const handleCreate = async () => {
    if (!selectedStore || !planName || !file) return;
    setCreating(true);
    const formData = new FormData();
    formData.append('shopId', selectedStore);
    formData.append('planName', planName);
    formData.append('file', file);
    const userId = typeof window !== 'undefined' ? localStorage.getItem('erp_user_id') || '' : '';
    if (userId) formData.append('createdBy', userId);

    const res = await apiCall('/api/fba-shipments', 'POST');
    // Note: apiCall doesn't support FormData, use raw fetch
    try {
      const response = await fetch('/api/fba-shipments', {
        method: 'POST',
        headers: { 'x-user-id': userId },
        body: formData,
      });
      const result = await response.json();
      setCreating(false);
      if (result.success) {
        alert(result.message || '创建成功');
        setCreateOpen(false);
        setSelectedStore('');
        setPlanName('');
        setFile(null);
        refresh();
      } else {
        alert(result.error || '创建失败');
      }
    } catch (e) {
      setCreating(false);
      alert('创建失败: ' + (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">FBA 发货管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">亚马逊 FBA 发货计划管理</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-1" />新建 FBA 发货
        </Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索发货单号、计划名称..."
        filters={
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
            <option value="">全部状态</option>
            <option value="draft">草稿</option>
            <option value="boxed">已装箱</option>
            <option value="generated">已生成文件</option>
            <option value="shipped">已发货</option>
          </select>
        }
        loading={loading}
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
        columns={<><Th>发货单号</Th><Th>店铺</Th><Th>计划名称</Th><Th>商品数</Th><Th>箱数</Th><Th>总重量</Th><Th>状态</Th><Th>创建时间</Th><Th>操作</Th></>}
      >
        {data.map((s) => (
          <tr key={s.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-mono text-xs">{s.shipment_no}</Td>
            <Td className="text-sm">{s.shop?.name || '-'}</Td>
            <Td className="font-medium">{s.plan_name}</Td>
            <Td className="text-sm font-mono">{s.total_items}</Td>
            <Td className="text-sm font-mono">{s.total_boxes}</Td>
            <Td className="text-sm">
              {s.total_weight_kg ? `${s.total_weight_kg}kg / ${s.total_weight_lb}lb` : '-'}
            </Td>
            <Td><span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[s.status]?.color}`}>{statusLabels[s.status]?.text}</span></Td>
            <Td className="text-sm text-muted-foreground">{new Date(s.created_at).toLocaleDateString('zh-CN')}</Td>
            <Td>
              <a href={`/fba-shipments/${s.id}`}>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
                  <Eye className="h-3.5 w-3.5 mr-1" />详情
                </Button>
              </a>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>新建 FBA 发货</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">选择店铺</label>
              <select value={selectedStore} onChange={(e) => setSelectedStore(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">请选择 Amazon 店铺</option>
                {stores.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">计划名称</label>
              <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="如：9月补货计划" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">上传发货计划 Excel</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 cursor-pointer hover:border-primary/50 transition-colors"
              >
                {file ? (
                  <>
                    <FileDown className="h-6 w-6 text-emerald-600" />
                    <span className="text-sm text-emerald-600">{file.name}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">点击上传或拖拽文件至此</span>
                    <span className="text-xs text-muted-foreground">支持 .xlsx, .xls</span>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>取消</Button>
            <Button onClick={handleCreate} disabled={creating || !selectedStore || !planName || !file}>
              {creating ? '创建中...' : '确认创建'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
