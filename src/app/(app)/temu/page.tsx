'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { apiCall, useApiList } from '@/hooks/use-api';
import { formatDateTime } from '@/lib/utils';

const BIZ_STATUS_MAP: Record<string, { label: string; variant: 'default' | 'destructive' | 'secondary' | 'outline' }> = {
  on_sale: { label: '在售', variant: 'default' },
  out_of_stock: { label: '断货', variant: 'destructive' },
  slow_moving: { label: '滞销', variant: 'secondary' },
  clearance: { label: '清货', variant: 'outline' },
};

const EXCEPTION_STATUS_MAP: Record<string, { label: string; variant: 'default' | 'destructive' | 'secondary' }> = {
  pending: { label: '待处理', variant: 'destructive' },
  processing: { label: '处理中', variant: 'secondary' },
  closed: { label: '已关闭', variant: 'default' },
};

const LEVEL_MAP: Record<string, { label: string; className: string }> = {
  P1: { label: 'P1', className: 'bg-red-500 text-white' },
  P2: { label: 'P2', className: 'bg-orange-500 text-white' },
  P3: { label: 'P3', className: 'bg-blue-500 text-white' },
};

// ==================== 经营看板 Tab ====================
function DashboardTab() {
  const [data, setData] = useState<{ stores: { id: string; name: string }[]; dashboards: any[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{ stores: { id: string; name: string }[]; dashboards: any[] }>('/api/temu/dashboard');
    if (res.success && res.data) setData(res.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">加载中...</div>;
  if (!data || data.dashboards.length === 0) return <div className="p-8 text-center text-muted-foreground">暂无数据</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.dashboards.map((d: any) => (
          <Card key={d.store_id} className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">{d.store_name}</h3>
              <span className="text-sm text-muted-foreground">周: {d.week_start || '—'}</span>
            </div>
            {!d.metrics ? (
              <div className="text-sm text-muted-foreground">暂无已提交周报</div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <MetricItem label="毛利额" value={`¥${(d.metrics.gross_profit || 0).toFixed(0)}`} prev={d.prev_metrics?.gross_profit} />
                <MetricItem label="毛利率" value={`${((d.metrics.gross_margin_rate || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.gross_margin_rate} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <MetricItem label="罚款总额" value={`¥${(d.metrics.penalty_total || 0).toFixed(0)}`} prev={d.prev_metrics?.penalty_total} />
                <MetricItem label="罚款占毛利比" value={`${((d.metrics.penalty_ratio || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.penalty_ratio} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} warn={(d.metrics.penalty_ratio || 0) > 0.3} />
                <MetricItem label="断货率" value={`${((d.metrics.stockout_rate || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.stockout_rate} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <MetricItem label="动销率" value={`${((d.metrics.sell_through_rate || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.sell_through_rate} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <MetricItem label="库存周转天数" value={`${(d.metrics.inventory_turnover_days || 0).toFixed(1)}天`} prev={d.prev_metrics?.inventory_turnover_days} fmt={(v: number) => `${v.toFixed(1)}天`} />
                <MetricItem label="滞销占比" value={`${((d.metrics.slow_moving_ratio || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.slow_moving_ratio} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <MetricItem label="上新通过率" value={`${((d.metrics.new_approval_rate || 0) * 100).toFixed(1)}%`} prev={d.prev_metrics?.new_approval_rate} fmt={(v: number) => `${(v * 100).toFixed(1)}%`} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function MetricItem({ label, value, prev, fmt, warn }: { label: string; value: string; prev?: number; fmt?: (v: number) => string; warn?: boolean }) {
  const showArrow = prev !== undefined && prev !== null;
  const isUp = showArrow && prev !== undefined;
  return (
    <div className="space-y-0.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`font-medium ${warn ? 'text-red-500' : ''}`}>
        {value}
        {showArrow && isUp && (
          <span className="ml-1 text-xs text-muted-foreground">
            {fmt ? fmt(prev!) : prev}
          </span>
        )}
      </div>
    </div>
  );
}

// ==================== SKU 主数据 Tab ====================
function SkuMasterTab() {
  const [storeId, setStoreId] = useState('');
  const [bizStatus, setBizStatus] = useState('');
  const [search, setSearch] = useState('');
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [editSpv, setEditSpv] = useState<any>(null);
  const [batchStatusOpen, setBatchStatusOpen] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');

  const { data, loading, refresh } = useApiList<any>('/api/temu/skus', {
    store_id: storeId === 'all' ? '' : storeId, biz_status: bizStatus === 'all' ? '' : bizStatus, search,
  });

  useEffect(() => {
    apiCall<{ stores: { id: string; name: string }[] }>('/api/temu/dashboard').then(res => {
      if (res.success && res.data?.stores) setStores(res.data.stores);
    });
  }, []);

  const handleSaveExt = async (spvId: string, extData: any) => {
    const res = await apiCall(`/api/temu/skus/${spvId}/ext`, 'POST', extData);
    if (res.success) {
      setEditSpv(null);
      refresh();
    } else {
      alert(res.error || '保存失败');
    }
  };

  const handleBatchStatus = async () => {
    if (selected.length === 0 || !batchStatus) return;
    const res = await apiCall('/api/temu/skus/batch-status', 'POST', { spv_ids: selected, biz_status: batchStatus });
    if (res.success) {
      setBatchStatusOpen(false);
      setSelected([]);
      setBatchStatus('');
      refresh();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="店铺" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部店铺</SelectItem>
            {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={bizStatus} onValueChange={setBizStatus}>
          <SelectTrigger className="w-[120px]"><SelectValue placeholder="状态" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            {Object.entries(BIZ_STATUS_MAP).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input placeholder="搜索 SKU/品名..." className="w-[200px]" value={search}
          onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && refresh()} />
        {selected.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setBatchStatusOpen(true)}>
            批量改状态 ({selected.length})
          </Button>
        )}
      </div>

      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-3 py-2 text-left"><input type="checkbox" onChange={e => setSelected(e.target.checked ? data.map((d: any) => d.spv_id) : [])} /></th>
              <th className="px-3 py-2 text-left">Temu SKU</th>
              <th className="px-3 py-2 text-left">款号/品名</th>
              <th className="px-3 py-2 text-left">颜色/尺码</th>
              <th className="px-3 py-2 text-left">供货价</th>
              <th className="px-3 py-2 text-left">采购成本</th>
              <th className="px-3 py-2 text-left">状态</th>
              <th className="px-3 py-2 text-left">证书有效期</th>
              <th className="px-3 py-2 text-left">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">加载中...</td></tr>
            ) : data.length === 0 ? (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">暂无数据</td></tr>
            ) : data.map((item: any) => {
              const attrs = item.attributes || {};
              const color = attrs.color || attrs['颜色'] || '—';
              const size = attrs.size || attrs['尺码'] || '—';
              const ext = item.ext;
              const status = ext?.biz_status || 'on_sale';
              const statusInfo = BIZ_STATUS_MAP[status] || BIZ_STATUS_MAP.on_sale;
              const certDays = ext?.cert_expires_at ? Math.ceil((new Date(ext.cert_expires_at).getTime() - Date.now()) / 86400000) : null;
              return (
                <tr key={item.spv_id} className="border-t hover:bg-muted/30">
                  <td className="px-3 py-2"><input type="checkbox" checked={selected.includes(item.spv_id)}
                    onChange={e => setSelected(e.target.checked ? [...selected, item.spv_id] : selected.filter(id => id !== item.spv_id))} /></td>
                  <td className="px-3 py-2 font-mono text-xs">{item.shop_sku || '—'}</td>
                  <td className="px-3 py-2"><div className="font-medium">{item.product_sku}</div><div className="text-xs text-muted-foreground truncate max-w-[200px]">{item.product_name}</div></td>
                  <td className="px-3 py-2 text-xs">{color} / {size}</td>
                  <td className="px-3 py-2">{ext?.supply_price ? `¥${ext.supply_price}` : '—'}</td>
                  <td className="px-3 py-2 text-muted-foreground">{item.cost_price ? `¥${item.cost_price}` : '—'}</td>
                  <td className="px-3 py-2"><Badge variant={statusInfo.variant}>{statusInfo.label}</Badge></td>
                  <td className="px-3 py-2">
                    {ext?.cert_expires_at ? (
                      <span className={certDays !== null && certDays <= 60 ? 'text-yellow-600 font-medium' : ''}>
                        {ext.cert_expires_at}
                        {certDays !== null && certDays <= 60 && ` (${certDays}天)`}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="ghost" onClick={() => setEditSpv(item)}>
                      {ext ? '编辑' : '完善'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editSpv && <EditExtDialog spv={editSpv} onClose={() => setEditSpv(null)} onSave={handleSaveExt} />}

      <Dialog open={batchStatusOpen} onOpenChange={setBatchStatusOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>批量修改状态</DialogTitle></DialogHeader>
          <div className="space-y-3 py-3">
            <Label>新状态</Label>
            <Select value={batchStatus} onValueChange={setBatchStatus}>
              <SelectTrigger><SelectValue placeholder="选择状态" /></SelectTrigger>
              <SelectContent>
                {Object.entries(BIZ_STATUS_MAP).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchStatusOpen(false)}>取消</Button>
            <Button onClick={handleBatchStatus} disabled={!batchStatus}>确认</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditExtDialog({ spv, onClose, onSave }: { spv: any; onClose: () => void; onSave: (spvId: string, data: any) => void }) {
  const ext = spv.ext || {};
  const [form, setForm] = useState({
    supply_price: ext.supply_price || '',
    biz_status: ext.biz_status || 'on_sale',
    first_order_date: ext.first_order_date || '',
    cert_expires_at: ext.cert_expires_at || '',
    is_set: ext.is_set || false,
    set_count: ext.set_count || 1,
    title_keywords: ext.title_keywords || spv.product_name || '',
    category: ext.category || '',
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>编辑扩展信息</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="text-sm text-muted-foreground bg-muted/30 rounded p-2">
            Temu SKU: {spv.shop_sku} | {spv.product_sku} - {spv.product_name}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>供货价</Label><Input type="number" value={form.supply_price} onChange={e => setForm({ ...form, supply_price: e.target.value })} /></div>
            <div><Label>状态</Label>
              <Select value={form.biz_status} onValueChange={v => setForm({ ...form, biz_status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(BIZ_STATUS_MAP).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>首单日期</Label><Input type="date" value={form.first_order_date} onChange={e => setForm({ ...form, first_order_date: e.target.value })} /></div>
            <div><Label>证书有效期</Label><Input type="date" value={form.cert_expires_at} onChange={e => setForm({ ...form, cert_expires_at: e.target.value })} /></div>
            <div><Label>标题关键词</Label><Input value={form.title_keywords} onChange={e => setForm({ ...form, title_keywords: e.target.value })} /></div>
            <div><Label>类目</Label><Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
            <div className="flex items-center gap-2 pt-6">
              <input type="checkbox" id="is_set" checked={form.is_set} onChange={e => setForm({ ...form, is_set: e.target.checked })} />
              <Label htmlFor="is_set">套装</Label>
            </div>
            {form.is_set && <div><Label>套装件数</Label><Input type="number" value={form.set_count} onChange={e => setForm({ ...form, set_count: e.target.value })} /></div>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={() => onSave(spv.spv_id, {
            ...form,
            supply_price: form.supply_price ? Number(form.supply_price) : null,
            set_count: Number(form.set_count) || 1,
          })}>保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== 周度填报 Tab ====================
function WeeklyReportTab() {
  const [storeId, setStoreId] = useState('');
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editReport, setEditReport] = useState<any | null>(null);
  const [isNew, setIsNew] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (storeId && storeId !== 'all') params.set('store_id', storeId);
    const res = await apiCall<any>(`/api/temu/weekly-reports?${params}`);
    if (res.success && res.data) setReports((res.data as any).items || []);
    setLoading(false);
  }, [storeId]);

  useEffect(() => {
    apiCall<{ stores: { id: string; name: string }[] }>('/api/temu/dashboard').then(res => {
      if (res.success && res.data?.stores) setStores(res.data.stores);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="店铺" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部店铺</SelectItem>
            {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => { setIsNew(true); setEditReport({}); }}>新增周报</Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-3 py-2 text-left">店铺</th>
              <th className="px-3 py-2 text-left">周起始</th>
              <th className="px-3 py-2 text-right">结算金额</th>
              <th className="px-3 py-2 text-right">毛利额</th>
              <th className="px-3 py-2 text-right">罚款总额</th>
              <th className="px-3 py-2 text-left">状态</th>
              <th className="px-3 py-2 text-left">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">加载中...</td></tr>
            ) : reports.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">暂无数据</td></tr>
            ) : reports.map((r: any) => {
              const gross = (Number(r.settlement_amount) || 0) - (Number(r.purchase_cost) || 0) - (Number(r.freight_cost) || 0) - (Number(r.packaging_cost) || 0);
              const penalty = (Number(r.penalty_stockout) || 0) + (Number(r.penalty_delay) || 0) + (Number(r.penalty_quality) || 0) + (Number(r.penalty_ip) || 0);
              return (
                <tr key={r.id} className="border-t hover:bg-muted/30">
                  <td className="px-3 py-2">{stores.find(s => s.id === r.store_id)?.name || r.store_id}</td>
                  <td className="px-3 py-2">{r.week_start}</td>
                  <td className="px-3 py-2 text-right">¥{Number(r.settlement_amount || 0).toFixed(0)}</td>
                  <td className="px-3 py-2 text-right">¥{gross.toFixed(0)}</td>
                  <td className="px-3 py-2 text-right">¥{penalty.toFixed(0)}</td>
                  <td className="px-3 py-2"><Badge variant={r.status === 'submitted' ? 'default' : 'secondary'}>{r.status === 'submitted' ? '已提交' : '草稿'}</Badge></td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="ghost" disabled={r.status === 'submitted'}
                      onClick={() => { setIsNew(false); setEditReport(r); }}>
                      {r.status === 'submitted' ? '查看' : '编辑'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editReport && <WeeklyReportDialog report={editReport} isNew={isNew} stores={stores} onClose={() => setEditReport(null)} onSaved={load} />}
    </div>
  );
}

function WeeklyReportDialog({ report, isNew, stores, onClose, onSaved }: { report: any; isNew: boolean; stores: { id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const isReadonly = report.status === 'submitted';
  const [form, setForm] = useState({
    store_id: report.store_id || '',
    week_start: report.week_start || '',
    settlement_amount: report.settlement_amount || 0,
    purchase_cost: report.purchase_cost || 0,
    freight_cost: report.freight_cost || 0,
    packaging_cost: report.packaging_cost || 0,
    penalty_stockout: report.penalty_stockout || 0,
    penalty_delay: report.penalty_delay || 0,
    penalty_quality: report.penalty_quality || 0,
    penalty_ip: report.penalty_ip || 0,
    received_amount: report.received_amount || 0,
    on_sale_sku_count: report.on_sale_sku_count || 0,
    out_of_stock_sku_count: report.out_of_stock_sku_count || 0,
    active_sku_count: report.active_sku_count || 0,
    inventory_amount: report.inventory_amount || 0,
    slow_moving_amount: report.slow_moving_amount || 0,
    new_submitted_count: report.new_submitted_count || 0,
    approved_count: report.approved_count || 0,
    fluct_notes: report.fluct_notes || '',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async (submit: boolean) => {
    setSubmitting(true);
    let res;
    if (isNew) {
      res = await apiCall<any>('/api/temu/weekly-reports', 'POST', form);
    } else {
      res = await apiCall<any>(`/api/temu/weekly-reports/${report.id}`, 'PUT', form);
    }
    if (!res.success) { alert(res.error); setSubmitting(false); return; }

    if (submit && !isNew) {
      const subRes = await apiCall(`/api/temu/weekly-reports/${report.id}/submit`, 'POST');
      if (!subRes.success) { alert(subRes.error); setSubmitting(false); return; }
    } else if (submit && isNew && res.data?.id) {
      const subRes = await apiCall(`/api/temu/weekly-reports/${res.data.id}/submit`, 'POST');
      if (!subRes.success) { alert(subRes.error); setSubmitting(false); return; }
    }
    setSubmitting(false);
    onClose();
    onSaved();
  };

  const handleCopyLast = async () => {
    if (!report.id) return;
    const res = await apiCall<any>(`/api/temu/weekly-reports/${report.id}/copy-last`, 'POST');
    if (res.success && res.data) {
      const d = res.data as any;
      setForm({
        ...form,
        settlement_amount: d.settlement_amount, purchase_cost: d.purchase_cost,
        freight_cost: d.freight_cost, packaging_cost: d.packaging_cost,
        penalty_stockout: d.penalty_stockout, penalty_delay: d.penalty_delay,
        penalty_quality: d.penalty_quality, penalty_ip: d.penalty_ip,
        received_amount: d.received_amount, on_sale_sku_count: d.on_sale_sku_count,
        out_of_stock_sku_count: d.out_of_stock_sku_count, active_sku_count: d.active_sku_count,
        inventory_amount: d.inventory_amount, slow_moving_amount: d.slow_moving_amount,
        new_submitted_count: d.new_submitted_count, approved_count: d.approved_count,
      });
    } else { alert(res.error || '复制失败'); }
  };

  const numFields = [
    ['settlement_amount', '供货结算金额'], ['purchase_cost', '采购成本'], ['freight_cost', '头程物流费用'], ['packaging_cost', '包材费用'],
    ['penalty_stockout', '缺货罚款'], ['penalty_delay', '延迟罚款'], ['penalty_quality', '质量罚款'], ['penalty_ip', '侵权罚款'],
    ['received_amount', '回款金额'], ['inventory_amount', '期末库存金额'], ['slow_moving_amount', '滞销库存金额'],
  ];
  const countFields = [['on_sale_sku_count', '在售SKU数'], ['out_of_stock_sku_count', '断货SKU数'], ['active_sku_count', '有动销SKU数'], ['new_submitted_count', '上新提报数'], ['approved_count', '审版通过数']];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{isNew ? '新增周报' : isReadonly ? '查看周报' : '编辑周报'}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>店铺*</Label>
              <Select value={form.store_id} onValueChange={v => setForm({ ...form, store_id: v })} disabled={isReadonly || !isNew}>
                <SelectTrigger><SelectValue placeholder="选择店铺" /></SelectTrigger>
                <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>周起始日期*</Label><Input type="date" value={form.week_start} disabled={isReadonly || !isNew} onChange={e => setForm({ ...form, week_start: e.target.value })} /></div>
          </div>

          <div className="text-sm font-medium pt-2">金额区</div>
          <div className="grid grid-cols-3 gap-2">
            {numFields.map(([key, label]) => (
              <div key={key}><Label className="text-xs">{label}</Label>
                <Input type="number" value={form[key as keyof typeof form] as number} disabled={isReadonly}
                  onChange={e => setForm({ ...form, [key]: Number(e.target.value) })} />
              </div>
            ))}
          </div>

          <div className="text-sm font-medium pt-2">SKU 结构区</div>
          <div className="grid grid-cols-3 gap-2">
            {countFields.map(([key, label]) => (
              <div key={key}><Label className="text-xs">{label}</Label>
                <Input type="number" value={form[key as keyof typeof form] as number} disabled={isReadonly}
                  onChange={e => setForm({ ...form, [key]: Number(e.target.value) })} />
              </div>
            ))}
          </div>

          <div><Label>波动说明</Label><Textarea value={form.fluct_notes} disabled={isReadonly}
            onChange={e => setForm({ ...form, fluct_notes: e.target.value })} placeholder="环比波动超过50%时必填" /></div>
        </div>
        <DialogFooter>
          {!isReadonly && !isNew && <Button variant="outline" onClick={handleCopyLast}>复制上周</Button>}
          <Button variant="outline" onClick={onClose}>{isReadonly ? '关闭' : '取消'}</Button>
          {!isReadonly && <Button variant="outline" disabled={submitting} onClick={() => handleSave(false)}>暂存</Button>}
          {!isReadonly && <Button disabled={submitting} onClick={() => handleSave(true)}>提交</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== SKU 周度数据 Tab ====================
function SkuWeeklyTab() {
  const [storeId, setStoreId] = useState('');
  const [weekStart, setWeekStart] = useState('');
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [importOpen, setImportOpen] = useState(false);

  const { data, loading } = useApiList<any>('/api/temu/sku-weekly', { store_id: storeId === 'all' ? '' : storeId, week_start: weekStart });

  useEffect(() => {
    apiCall<{ stores: { id: string; name: string }[] }>('/api/temu/dashboard').then(res => {
      if (res.success && res.data?.stores) setStores(res.data.stores);
    });
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="店铺" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部店铺</SelectItem>
            {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input type="date" value={weekStart} onChange={e => setWeekStart(e.target.value)} className="w-[160px]" />
        <Button size="sm" onClick={() => setImportOpen(true)}>导入数据</Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-3 py-2 text-left">周起始</th>
              <th className="px-3 py-2 text-left">规格ID</th>
              <th className="px-3 py-2 text-right">周销量</th>
              <th className="px-3 py-2 text-right">期末库存</th>
              <th className="px-3 py-2 text-right">库龄(天)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">加载中...</td></tr>
            ) : data.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">暂无数据</td></tr>
            ) : data.map((item: any) => (
              <tr key={item.id} className="border-t hover:bg-muted/30">
                <td className="px-3 py-2">{item.week_start}</td>
                <td className="px-3 py-2 font-mono text-xs">{item.spv_id}</td>
                <td className="px-3 py-2 text-right">{item.weekly_sales}</td>
                <td className="px-3 py-2 text-right">{item.stock_qty}</td>
                <td className="px-3 py-2 text-right">{item.stock_age_days}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} endpoint="/api/temu/sku-weekly" title="导入 SKU 周度数据" />
    </div>
  );
}

function ImportDialog({ open, onClose, endpoint, title }: { open: boolean; onClose: () => void; endpoint: string; title: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(endpoint, { method: 'POST', body: fd, credentials: 'same-origin' });
    const json = await res.json();
    setResult(json);
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <Input type="file" accept=".xlsx,.xls" onChange={e => { setFile(e.target.files?.[0] || null); setResult(null); }} />
          {result && (
            <div className="text-sm space-y-1">
              <div>总数: {result.data?.total || 0}</div>
              <div className="text-green-600">匹配: {result.data?.matched || 0}</div>
              <div className="text-red-600">未匹配: {result.data?.unmatched || 0}</div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>关闭</Button>
          <Button disabled={!file || loading} onClick={handleUpload}>{loading ? '上传中...' : '导入'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== 异常预警 Tab ====================
function ExceptionsTab() {
  const [storeId, setStoreId] = useState('');
  const [level, setLevel] = useState('');
  const [status, setStatus] = useState('');
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [editException, setEditException] = useState<any>(null);

  const { data, loading, refresh } = useApiList<any>('/api/temu/exceptions', { store_id: storeId === 'all' ? '' : storeId, level: level === 'all' ? '' : level, status: status === 'all' ? '' : status });

  useEffect(() => {
    apiCall<{ stores: { id: string; name: string }[] }>('/api/temu/dashboard').then(res => {
      if (res.success && res.data?.stores) setStores(res.data.stores);
    });
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="店铺" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部店铺</SelectItem>
            {stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger className="w-[100px]"><SelectValue placeholder="等级" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部</SelectItem>
            <SelectItem value="P1">P1</SelectItem><SelectItem value="P2">P2</SelectItem><SelectItem value="P3">P3</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[120px]"><SelectValue placeholder="状态" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部</SelectItem>
            <SelectItem value="pending">待处理</SelectItem><SelectItem value="processing">处理中</SelectItem><SelectItem value="closed">已关闭</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => setNewOpen(true)}>上报异常</Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-3 py-2 text-left">单号</th>
              <th className="px-3 py-2 text-left">店铺</th>
              <th className="px-3 py-2 text-left">等级</th>
              <th className="px-3 py-2 text-left">类型</th>
              <th className="px-3 py-2 text-right">金额</th>
              <th className="px-3 py-2 text-left">状态</th>
              <th className="px-3 py-2 text-left">时间</th>
              <th className="px-3 py-2 text-left">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">加载中...</td></tr>
            ) : data.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">暂无数据</td></tr>
            ) : data.map((item: any) => (
              <tr key={item.id} className="border-t hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-xs">{item.exception_no}</td>
                <td className="px-3 py-2">{item.store_name}</td>
                <td className="px-3 py-2"><Badge className={LEVEL_MAP[item.level]?.className || ''}>{item.level}</Badge></td>
                <td className="px-3 py-2">{item.type}</td>
                <td className="px-3 py-2 text-right">{item.amount ? `¥${item.amount}` : '—'}</td>
                <td className="px-3 py-2"><Badge variant={EXCEPTION_STATUS_MAP[item.status]?.variant}>{EXCEPTION_STATUS_MAP[item.status]?.label}</Badge></td>
                <td className="px-3 py-2 text-xs">{formatDateTime(item.created_at)}</td>
                <td className="px-3 py-2"><Button size="sm" variant="ghost" onClick={() => setEditException(item)}>处理</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {newOpen && <NewExceptionDialog stores={stores} onClose={() => setNewOpen(false)} onSaved={refresh} />}
      {editException && <EditExceptionDialog exception={editException} onClose={() => setEditException(null)} onSaved={refresh} />}
    </div>
  );
}

function NewExceptionDialog({ stores, onClose, onSaved }: { stores: { id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ store_id: '', level: 'P3', type: '', amount: '', occurred_at: '', description: '' });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const res = await apiCall('/api/temu/exceptions', 'POST', {
      ...form,
      amount: form.amount ? Number(form.amount) : null,
    });
    setSaving(false);
    if (res.success) { onClose(); onSaved(); } else { alert(res.error); }
  };

  const types = ['侵权预警', '律师函', '资金冻结', '店铺限流', '质量事故', '爆款断货', '罚款超标', '质检不合格', '证书临期', '滞销预警', '数据异常'];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>上报异常</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>店铺*</Label>
              <Select value={form.store_id} onValueChange={v => setForm({ ...form, store_id: v })}>
                <SelectTrigger><SelectValue placeholder="选择店铺" /></SelectTrigger>
                <SelectContent>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>等级*</Label>
              <Select value={form.level} onValueChange={v => setForm({ ...form, level: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="P1">P1</SelectItem><SelectItem value="P2">P2</SelectItem><SelectItem value="P3">P3</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label>类型*</Label>
              <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue placeholder="选择类型" /></SelectTrigger>
                <SelectContent>{types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>涉及金额</Label><Input type="number" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} /></div>
            <div><Label>发生时间</Label><Input type="datetime-local" value={form.occurred_at} onChange={e => setForm({ ...form, occurred_at: e.target.value })} /></div>
          </div>
          <div><Label>问题描述</Label><Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button disabled={saving || !form.store_id || !form.type} onClick={handleSave}>提交</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditExceptionDialog({ exception, onClose, onSaved }: { exception: any; onClose: () => void; onSaved: () => void }) {
  const [handlePlan, setHandlePlan] = useState(exception.handle_plan || '');
  const [handleResult, setHandleResult] = useState(exception.handle_result || '');
  const [supervisorComment, setSupervisorComment] = useState(exception.supervisor_comment || '');
  const [saving, setSaving] = useState(false);

  const handleProcess = async () => {
    setSaving(true);
    const res = await apiCall(`/api/temu/exceptions/${exception.id}`, 'PUT', { status: 'processing', handle_plan: handlePlan });
    setSaving(false);
    if (res.success) { onClose(); onSaved(); } else { alert(res.error); }
  };

  const handleClose = async () => {
    setSaving(true);
    const res = await apiCall(`/api/temu/exceptions/${exception.id}`, 'PUT', { status: 'closed', handle_result: handleResult, supervisor_comment: supervisorComment });
    setSaving(false);
    if (res.success) { onClose(); onSaved(); } else { alert(res.error); }
  };

  const handleComment = async () => {
    setSaving(true);
    const res = await apiCall(`/api/temu/exceptions/${exception.id}`, 'PUT', { supervisor_comment: supervisorComment });
    setSaving(false);
    if (res.success) { onClose(); onSaved(); } else { alert(res.error); }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>异常处理 - {exception.exception_no}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="text-sm bg-muted/30 rounded p-3 space-y-1">
            <div>店铺: {exception.store_name} | 等级: {exception.level} | 类型: {exception.type}</div>
            <div>状态: <Badge variant={EXCEPTION_STATUS_MAP[exception.status]?.variant}>{EXCEPTION_STATUS_MAP[exception.status]?.label}</Badge></div>
            <div>描述: {exception.description || '—'}</div>
            {exception.handle_plan && <div>处理方案: {exception.handle_plan}</div>}
            {exception.handle_result && <div>处理结果: {exception.handle_result}</div>}
          </div>

          {exception.status === 'pending' && (
            <div><Label>处理方案*</Label><Textarea value={handlePlan} onChange={e => setHandlePlan(e.target.value)} /></div>
          )}
          {exception.status === 'processing' && (
            <div><Label>处理结果*</Label><Textarea value={handleResult} onChange={e => setHandleResult(e.target.value)} /></div>
          )}
          <div><Label>主管批示</Label><Textarea value={supervisorComment} onChange={e => setSupervisorComment(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>关闭</Button>
          {exception.status === 'pending' && <Button disabled={saving || !handlePlan} onClick={handleProcess}>转处理中</Button>}
          {exception.status === 'processing' && <Button disabled={saving || !handleResult} onClick={handleClose}>关闭异常</Button>}
          {exception.status === 'closed' && <Button disabled={saving} onClick={handleComment}>保存批示</Button>}
          {exception.status !== 'closed' && supervisorComment && <Button variant="ghost" disabled={saving} onClick={handleComment}>保存批示</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== 主页面 ====================
export default function TemuPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tab = searchParams.get('tab') || 'dashboard';

  const handleTabChange = (value: string) => {
    router.push(`/temu?tab=${value}`);
  };

  return (
    <div className="p-6">
      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="dashboard">经营看板</TabsTrigger>
          <TabsTrigger value="sku-master">SKU 主数据</TabsTrigger>
          <TabsTrigger value="weekly-report">周度填报</TabsTrigger>
          <TabsTrigger value="sku-weekly">SKU 周度数据</TabsTrigger>
          <TabsTrigger value="exceptions">异常预警</TabsTrigger>
        </TabsList>
        <TabsContent value="dashboard" className="mt-4"><DashboardTab /></TabsContent>
        <TabsContent value="sku-master" className="mt-4"><SkuMasterTab /></TabsContent>
        <TabsContent value="weekly-report" className="mt-4"><WeeklyReportTab /></TabsContent>
        <TabsContent value="sku-weekly" className="mt-4"><SkuWeeklyTab /></TabsContent>
        <TabsContent value="exceptions" className="mt-4"><ExceptionsTab /></TabsContent>
      </Tabs>
    </div>
  );
}
