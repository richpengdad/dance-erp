'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, DollarSign, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { useApiList, apiCall } from '@/hooks/use-api';
import { DataTable, Th, Td, StatusBadge } from '@/components/layout/data-table';
import type { Currency, ExchangeRate } from '@/lib/types';

export default function CurrenciesPage() {
  const [tab, setTab] = useState<'currencies' | 'rates'>('currencies');

  // Currencies state
  const [curSearch, setCurSearch] = useState('');
  const [curDialog, setCurDialog] = useState(false);
  const [curEdit, setCurEdit] = useState<Currency | null>(null);
  const [curForm, setCurForm] = useState({ code: '', name: '', name_en: '', symbol: '', is_active: true, sort_order: 99 });
  const [curDeleteId, setCurDeleteId] = useState<string | null>(null);
  const [curSaving, setCurSaving] = useState(false);

  // Rates state
  const [rateFromFilter, setRateFromFilter] = useState('');
  const [rateToFilter, setRateToFilter] = useState('');
  const [rateDialog, setRateDialog] = useState(false);
  const [rateEdit, setRateEdit] = useState<ExchangeRate | null>(null);
  const [rateForm, setRateForm] = useState({ from_currency: 'CNY', to_currency: 'USD', rate: '', effective_date: '', remark: '' });
  const [rateDeleteId, setRateDeleteId] = useState<string | null>(null);
  const [rateSaving, setRateSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const curApi = useApiList<Currency>('/api/currencies', { search: curSearch });
  const rateApi = useApiList<ExchangeRate>('/api/exchange-rates', { fromCurrency: rateFromFilter, toCurrency: rateToFilter });

  const openCurCreate = () => { setCurEdit(null); setCurForm({ code: '', name: '', name_en: '', symbol: '', is_active: true, sort_order: 99 }); setCurDialog(true); };
  const openCurEdit = (c: Currency) => { setCurEdit(c); setCurForm({ code: c.code, name: c.name, name_en: c.name_en || '', symbol: c.symbol || '', is_active: c.is_active, sort_order: c.sort_order }); setCurDialog(true); };

  const handleCurSave = async () => {
    if (!curForm.code || !curForm.name) { alert('代码和名称为必填项'); return; }
    setCurSaving(true);
    const res = curEdit ? await apiCall(`/api/currencies/${curEdit.id}`, 'PUT', curForm) : await apiCall('/api/currencies', 'POST', curForm);
    setCurSaving(false);
    if (res.success) { setCurDialog(false); curApi.refresh(); } else alert(res.error);
  };

  const handleCurDelete = async () => {
    if (!curDeleteId) return;
    const res = await apiCall(`/api/currencies/${curDeleteId}`, 'DELETE');
    if (res.success) { setCurDeleteId(null); curApi.refresh(); } else alert(res.error);
  };

  const openRateCreate = () => { setRateEdit(null); setRateForm({ from_currency: 'CNY', to_currency: 'USD', rate: '', effective_date: new Date().toISOString().slice(0, 10), remark: '' }); setRateDialog(true); };
  const openRateEdit = (r: ExchangeRate) => { setRateEdit(r); setRateForm({ from_currency: r.from_currency, to_currency: r.to_currency, rate: r.rate, effective_date: r.effective_date.slice(0, 10), remark: r.remark || '' }); setRateDialog(true); };

  const handleRateSave = async () => {
    if (!rateForm.from_currency || !rateForm.to_currency || !rateForm.rate) { alert('源币种、目标币种和汇率为必填项'); return; }
    setRateSaving(true);
    const res = rateEdit ? await apiCall(`/api/exchange-rates/${rateEdit.id}`, 'PUT', rateForm) : await apiCall('/api/exchange-rates', 'POST', rateForm);
    setRateSaving(false);
    if (res.success) { setRateDialog(false); rateApi.refresh(); } else alert(res.error);
  };

  const handleRateDelete = async () => {
    if (!rateDeleteId) return;
    const res = await apiCall(`/api/exchange-rates/${rateDeleteId}`, 'DELETE');
    if (res.success) { setRateDeleteId(null); rateApi.refresh(); } else alert(res.error);
  };

  const handleImport = async () => {
    try {
      const rates = JSON.parse(importText);
      if (!Array.isArray(rates)) { alert('请输入 JSON 数组'); return; }
      const res = await apiCall('/api/exchange-rates/import', 'POST', { rates });
      if (res.success) { alert(res.message); setImportOpen(false); setImportText(''); rateApi.refresh(); }
      else alert(res.error);
    } catch {
      alert('JSON 格式错误');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">币种与汇率管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">多币种管理及汇率录入/导入，支持自动换算</p>
        </div>
        <div className="flex gap-2">
          {tab === 'rates' && <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4 mr-1" />导入汇率</Button>}
          {tab === 'currencies' ? <Button onClick={openCurCreate}><Plus className="h-4 w-4 mr-1" />新增币种</Button> : <Button onClick={openRateCreate}><Plus className="h-4 w-4 mr-1" />新增汇率</Button>}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        <button onClick={() => setTab('currencies')} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === 'currencies' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>币种管理</button>
        <button onClick={() => setTab('rates')} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === 'rates' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>汇率管理</button>
      </div>

      {tab === 'currencies' ? (
        <DataTable
          searchValue={curSearch}
          onSearchChange={(v) => { setCurSearch(v); curApi.setPage(1); }}
          searchPlaceholder="搜索币种..."
          loading={curApi.loading}
          page={curApi.page}
          pageSize={curApi.pageSize}
          total={curApi.total}
          onPageChange={curApi.setPage}
          columns={<><Th>代码</Th><Th>名称</Th><Th>英文名</Th><Th>符号</Th><Th>排序</Th><Th>状态</Th><Th className="text-right">操作</Th></>}
        >
          {curApi.data.map((c) => (
            <tr key={c.id} className="border-b border-border hover:bg-muted/30">
              <Td className="font-mono font-medium">{c.code}</Td>
              <Td>{c.name}</Td>
              <Td className="text-muted-foreground">{c.name_en || '-'}</Td>
              <Td>{c.symbol || '-'}</Td>
              <Td>{c.sort_order}</Td>
              <Td><StatusBadge active={c.is_active} /></Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openCurEdit(c)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setCurDeleteId(c.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <DataTable
          searchValue=""
          onSearchChange={() => {}}
          filters={
            <>
              <select value={rateFromFilter} onChange={(e) => { setRateFromFilter(e.target.value); rateApi.setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">源币种</option>
                <option value="CNY">CNY</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
              <select value={rateToFilter} onChange={(e) => { setRateToFilter(e.target.value); rateApi.setPage(1); }} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">目标币种</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="JPY">JPY</option>
              </select>
            </>
          }
          loading={rateApi.loading}
          page={rateApi.page}
          pageSize={rateApi.pageSize}
          total={rateApi.total}
          onPageChange={rateApi.setPage}
          columns={<><Th>源币种</Th><Th>目标币种</Th><Th>汇率</Th><Th>生效日期</Th><Th>来源</Th><Th>备注</Th><Th className="text-right">操作</Th></>}
        >
          {rateApi.data.map((r) => (
            <tr key={r.id} className="border-b border-border hover:bg-muted/30">
              <Td className="font-mono font-medium">{r.from_currency}</Td>
              <Td className="font-mono">{r.to_currency}</Td>
              <Td className="font-mono font-medium text-primary">{parseFloat(r.rate).toFixed(6)}</Td>
              <Td>{new Date(r.effective_date).toLocaleDateString('zh-CN')}</Td>
              <Td><span className="text-xs text-muted-foreground">{r.source}</span></Td>
              <Td className="max-w-xs truncate text-sm text-muted-foreground">{r.remark || '-'}</Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openRateEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setRateDeleteId(r.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Td>
            </tr>
          ))}
        </DataTable>
      )}

      {/* Currency Dialog */}
      <Dialog open={curDialog} onOpenChange={setCurDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{curEdit ? '编辑币种' : '新增币种'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5"><Label>代码 *</Label><Input value={curForm.code} onChange={(e) => setCurForm({ ...curForm, code: e.target.value })} disabled={!!curEdit} placeholder="USD" /></div>
            <div className="space-y-1.5"><Label>名称 *</Label><Input value={curForm.name} onChange={(e) => setCurForm({ ...curForm, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>英文名</Label><Input value={curForm.name_en} onChange={(e) => setCurForm({ ...curForm, name_en: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>符号</Label><Input value={curForm.symbol} onChange={(e) => setCurForm({ ...curForm, symbol: e.target.value })} placeholder="$" /></div>
            <div className="space-y-1.5"><Label>排序</Label><Input value={curForm.sort_order} onChange={(e) => setCurForm({ ...curForm, sort_order: parseInt(e.target.value) || 0 })} type="number" /></div>
            <div className="flex items-center gap-2"><Switch checked={curForm.is_active} onCheckedChange={(v) => setCurForm({ ...curForm, is_active: v })} /><Label>启用</Label></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCurDialog(false)}>取消</Button><Button onClick={handleCurSave} disabled={curSaving}>{curSaving ? '保存中...' : '保存'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rate Dialog */}
      <Dialog open={rateDialog} onOpenChange={setRateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{rateEdit ? '编辑汇率' : '新增汇率'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5"><Label>源币种 *</Label><select value={rateForm.from_currency} onChange={(e) => setRateForm({ ...rateForm, from_currency: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="CNY">CNY</option><option value="USD">USD</option><option value="EUR">EUR</option></select></div>
            <div className="space-y-1.5"><Label>目标币种 *</Label><select value={rateForm.to_currency} onChange={(e) => setRateForm({ ...rateForm, to_currency: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="JPY">JPY</option><option value="SGD">SGD</option></select></div>
            <div className="col-span-2 space-y-1.5"><Label>汇率 *</Label><Input value={rateForm.rate} onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })} type="number" step="0.000001" placeholder="0.139000" /></div>
            <div className="space-y-1.5"><Label>生效日期</Label><Input value={rateForm.effective_date} onChange={(e) => setRateForm({ ...rateForm, effective_date: e.target.value })} type="date" /></div>
            <div className="col-span-2 space-y-1.5"><Label>备注</Label><Input value={rateForm.remark} onChange={(e) => setRateForm({ ...rateForm, remark: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setRateDialog(false)}>取消</Button><Button onClick={handleRateSave} disabled={rateSaving}>{rateSaving ? '保存中...' : '保存'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量导入汇率</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              格式: JSON 数组，每项包含 from_currency, to_currency, rate, effective_date (可选)
            </div>
            <div className="space-y-1.5">
              <Label>JSON 数据</Label>
              <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={8} className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs" placeholder='[{"from_currency":"CNY","to_currency":"USD","rate":"0.139"}]' />
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setImportOpen(false)}>取消</Button><Button onClick={handleImport}>导入</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmations */}
      <AlertDialog open={!!curDeleteId} onOpenChange={(v) => !v && setCurDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>确认删除</AlertDialogTitle><AlertDialogDescription>确定要删除此币种吗？</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={handleCurDelete} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!rateDeleteId} onOpenChange={(v) => !v && setRateDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>确认删除</AlertDialogTitle><AlertDialogDescription>确定要删除此汇率吗？</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={handleRateDelete} className="bg-destructive text-destructive-foreground">确认删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
