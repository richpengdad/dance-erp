'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Calculator, Play, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { PricingRule, Company, Brand, Platform, Product, PricingRuleConfig } from '@/lib/types';

const ruleTypeLabels: Record<string, string> = {
  cost_plus: '成本加成',
  fixed_margin: '固定利润',
  tiered: '阶梯定价',
  competitor: '竞品定价',
};

interface FormState {
  name: string;
  rule_type: string;
  company_id: string;
  brand_id: string;
  platform_id: string;
  target_currency: string;
  is_active: boolean;
  priority: number;
  config: PricingRuleConfig;
}

const emptyForm: FormState = {
  name: '', rule_type: 'cost_plus', company_id: '', brand_id: '', platform_id: '', target_currency: 'USD', is_active: true, priority: 0,
  config: { markup_percent: 30, rounding: 0.99, shipping_cost: 0, platform_fee_percent: 0 },
};

export default function PricingPage() {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PricingRule | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);

  // Simulate state
  const [simOpen, setSimOpen] = useState(false);
  const [simRuleId, setSimRuleId] = useState('');
  const [simProductIds, setSimProductIds] = useState('');
  const [simStoreId, setSimStoreId] = useState('');
  const [simResults, setSimResults] = useState<Array<{ id: string; product_id: string; calculated_price: string; target_currency: string; breakdown: Record<string, unknown> }>>([]);
  const [selectedSims, setSelectedSims] = useState<Set<string>>(new Set());
  const [simulating, setSimulating] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await apiCall<{ companies: Company[]; brands: Brand[]; platforms: Platform[] }>('/api/options', 'GET');
      if (res.success && res.data) { setCompanies(res.data.companies); setBrands(res.data.brands); setPlatforms(res.data.platforms); }
    })();
  }, []);

  const { data, total, loading, page, setPage, refresh } = useApiList<PricingRule>('/api/pricing-rules', {
    search, companyId: companyFilter,
  });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (r: PricingRule) => {
    setEditing(r);
    setForm({
      name: r.name, rule_type: r.rule_type, company_id: r.company_id, brand_id: r.brand_id || '', platform_id: r.platform_id || '',
      target_currency: r.target_currency, is_active: r.is_active, priority: r.priority,
      config: r.config || emptyForm.config,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.rule_type || !form.company_id) { alert('规则名称、类型和公司为必填项'); return; }
    setSaving(true);
    const res = editing ? await apiCall(`/api/pricing-rules/${editing.id}`, 'PUT', form) : await apiCall('/api/pricing-rules', 'POST', form);
    setSaving(false);
    if (res.success) { setDialogOpen(false); refresh(); } else alert(res.error);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await apiCall(`/api/pricing-rules/${deleteId}`, 'DELETE');
    if (res.success) { setDeleteId(null); refresh(); } else alert(res.error);
  };

  const openSimulate = (r?: PricingRule) => {
    setSimRuleId(r?.id || '');
    setSimProductIds('');
    setSimStoreId('');
    setSimResults([]);
    setSelectedSims(new Set());
    setSimOpen(true);
  };

  const handleSimulate = async () => {
    if (!simRuleId) { alert('请选择定价规则'); return; }
    const productIds = simProductIds.split('\n').filter(Boolean);
    if (!productIds.length) { alert('请输入产品ID'); return; }
    setSimulating(true);
    const res = await apiCall<{ simulations: typeof simResults }>('/api/pricing-rules/simulate', 'POST', { pricing_rule_id: simRuleId, product_ids: productIds, store_id: simStoreId || null });
    setSimulating(false);
    if (res.success && res.data) { setSimResults(res.data.simulations || []); }
    else alert(res.error);
  };

  const toggleSim = (id: string) => {
    setSelectedSims((s) => { const ns = new Set(s); ns.has(id) ? ns.delete(id) : ns.add(id); return ns; });
  };

  const handleApply = async () => {
    if (selectedSims.size === 0) { alert('请选择要应用的模拟记录'); return; }
    setApplying(true);
    const res = await apiCall('/api/pricing-rules/apply', 'POST', { simulation_ids: Array.from(selectedSims) });
    setApplying(false);
    if (res.success) { alert(res.message); setSelectedSims(new Set()); setSimResults([]); }
    else alert(res.error);
  };

  const renderConfigForm = () => {
    const cfg = form.config;
    switch (form.rule_type) {
      case 'cost_plus':
        return <div className="space-y-1.5"><Label>加成百分比 (%)</Label><Input value={cfg.markup_percent || 0} onChange={(e) => setForm({ ...form, config: { ...cfg, markup_percent: parseFloat(e.target.value) || 0 } })} type="number" /></div>;
      case 'fixed_margin':
        return <div className="space-y-1.5"><Label>固定利润额</Label><Input value={cfg.fixed_margin || 0} onChange={(e) => setForm({ ...form, config: { ...cfg, fixed_margin: parseFloat(e.target.value) || 0 } })} type="number" /></div>;
      case 'tiered':
        return <div className="space-y-1.5"><Label>阶梯费率 (JSON)</Label><Textarea value={JSON.stringify(cfg.tiers || [], null, 2)} onChange={(e) => { try { const tiers = JSON.parse(e.target.value); setForm({ ...form, config: { ...cfg, tiers } }); } catch { /* ignore */ } }} rows={3} className="font-mono text-xs" /></div>;
      case 'competitor':
        return <div className="space-y-1.5"><Label>基础倍率 (默认1.5)</Label><Input value="1.5" disabled className="bg-muted" /></div>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">定价引擎</h1>
          <p className="mt-1 text-sm text-muted-foreground">多种定价规则、价格模拟与批量应用</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" />新增规则</Button>
      </div>

      <DataTable
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="搜索规则名称..."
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
        columns={<><Th>规则名称</Th><Th>类型</Th><Th>公司</Th><Th>品牌</Th><Th>平台</Th><Th>目标币种</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
      >
        {data.map((r) => (
          <tr key={r.id} className="border-b border-border hover:bg-muted/30 transition-colors">
            <Td className="font-medium"><Calculator className="inline mr-1.5 h-3.5 w-3.5 text-muted-foreground" />{r.name}</Td>
            <Td><span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-700">{ruleTypeLabels[r.rule_type] || r.rule_type}</span></Td>
            <Td className="text-sm">{r.company?.name || '-'}</Td>
            <Td className="text-sm">{r.brand?.name || '-'}</Td>
            <Td className="text-sm">{r.platform?.name || '-'}</Td>
            <Td>{r.target_currency}</Td>
            <Td><StatusBadge active={r.is_active} /></Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openSimulate(r)} title="价格模拟"><Play className="h-3.5 w-3.5 text-primary" /></Button>
                <Button variant="ghost" size="sm" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(r.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Td>
          </tr>
        ))}
      </DataTable>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? '编辑定价规则' : '新增定价规则'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2 space-y-1.5"><Label>规则名称 *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>定价类型 *</Label>
              <select value={form.rule_type} onChange={(e) => setForm({ ...form, rule_type: e.target.value, config: emptyForm.config })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="cost_plus">成本加成</option>
                <option value="fixed_margin">固定利润</option>
                <option value="tiered">阶梯定价</option>
                <option value="competitor">竞品定价</option>
              </select>
            </div>
            <div className="space-y-1.5"><Label>目标币种</Label><select value={form.target_currency} onChange={(e) => setForm({ ...form, target_currency: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="CNY">CNY</option><option value="JPY">JPY</option></select></div>
            <div className="space-y-1.5"><Label>公司 *</Label><select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value, brand_id: '' })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">请选择</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="space-y-1.5"><Label>品牌</Label><select value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">不限</option>{brands.filter((b) => !form.company_id || b.company_id === form.company_id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
            <div className="space-y-1.5"><Label>平台</Label><select value={form.platform_id} onChange={(e) => setForm({ ...form, platform_id: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">不限</option>{platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="space-y-1.5"><Label>优先级</Label><Input value={form.priority} onChange={(e) => setForm({ ...form, priority: parseInt(e.target.value) || 0 })} type="number" /></div>
            <div className="col-span-2 rounded-lg border border-border p-3"><div className="mb-2 text-sm font-medium">定价参数</div>{renderConfigForm()}</div>
            <div className="col-span-2 grid grid-cols-2 gap-4">
              <div className="space-y-1.5"><Label>运费</Label><Input value={form.config.shipping_cost || 0} onChange={(e) => setForm({ ...form, config: { ...form.config, shipping_cost: parseFloat(e.target.value) || 0 } })} type="number" /></div>
              <div className="space-y-1.5"><Label>平台费率 (%)</Label><Input value={form.config.platform_fee_percent || 0} onChange={(e) => setForm({ ...form, config: { ...form.config, platform_fee_percent: parseFloat(e.target.value) || 0 } })} type="number" /></div>
              <div className="space-y-1.5"><Label>取整 (如 0.99)</Label><Input value={form.config.rounding || 0} onChange={(e) => setForm({ ...form, config: { ...form.config, rounding: parseFloat(e.target.value) || 0 } })} type="number" step="0.01" /></div>
            </div>
            <div className="flex items-center gap-2"><Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} /><Label>启用</Label></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button><Button onClick={handleSave} disabled={saving}>{saving ? '保存中...' : '保存'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Simulate Dialog */}
      <Dialog open={simOpen} onOpenChange={setSimOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>价格模拟与批量应用</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>定价规则</Label>
                <select value={simRuleId} onChange={(e) => setSimRuleId(e.target.value)} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="">请选择</option>
                  {data.map((r) => <option key={r.id} value={r.id}>{r.name} ({ruleTypeLabels[r.rule_type]})</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>店铺 ID (可选，用于应用价格)</Label>
                <Input value={simStoreId} onChange={(e) => setSimStoreId(e.target.value)} placeholder="store-id" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>产品 ID（每行一个）</Label>
              <textarea value={simProductIds} onChange={(e) => setSimProductIds(e.target.value)} rows={3} className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs" placeholder="product-id-1&#10;product-id-2" />
            </div>
            <Button onClick={handleSimulate} disabled={simulating} className="w-full">
              {simulating ? <><Calculator className="h-4 w-4 mr-1 animate-spin" />计算中...</> : <><Play className="h-4 w-4 mr-1" />开始模拟</>}
            </Button>

            {simResults.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">模拟结果 ({simResults.length})</span>
                  <Button size="sm" onClick={handleApply} disabled={applying || selectedSims.size === 0}>
                    <CheckCheck className="h-4 w-4 mr-1" />应用选中 ({selectedSims.size})
                  </Button>
                </div>
                <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-muted/50">
                      <tr><Th className="w-8"></Th><Th>产品ID</Th><Th>计算价格</Th><Th>币种</Th><Th>明细</Th></tr>
                    </thead>
                    <tbody>
                      {simResults.map((s) => (
                        <tr key={s.id} className="border-b border-border">
                          <Td><input type="checkbox" checked={selectedSims.has(s.id)} onChange={() => toggleSim(s.id)} /></Td>
                          <Td className="font-mono text-xs">{s.product_id?.slice(0, 8)}</Td>
                          <Td className="font-mono font-bold text-primary">{s.calculated_price}</Td>
                          <Td>{s.target_currency}</Td>
                          <Td className="text-xs text-muted-foreground">
                            成本: {String(s.breakdown?.cost_price || '-')} | 汇率: {String(s.breakdown?.exchange_rate || '-')}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setSimOpen(false)}>关闭</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>确认删除</AlertDialogTitle><AlertDialogDescription>确定要删除此定价规则吗？</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
