'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall } from '@/hooks/use-api';
import type { WorkbenchSummary, Todo, Reminder } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ArrowRight, Check, ExternalLink, Package, Store, Boxes, AlertTriangle, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';

interface RateInfo {
  pair: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  prev_rate: number | null;
  trend: 'up' | 'down' | 'flat';
  effective_date: string;
}

const statusLabels: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  draft: { label: '草稿', variant: 'secondary' },
  boxed: { label: '已装箱', variant: 'default' },
  generated: { label: '已生成箱单', variant: 'default' },
  shipped: { label: '已发货', variant: 'outline' },
};

export default function DashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<WorkbenchSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<Date | null>(null);
  const [rates, setRates] = useState<RateInfo[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, ratesRes] = await Promise.all([
        apiCall<WorkbenchSummary>('/api/workbench/summary'),
        apiCall<RateInfo[]>('/api/exchange-rates/latest'),
      ]);
      if (summaryRes.data) setSummary(summaryRes.data);
      if (ratesRes.data) setRates(ratesRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Real-time clock
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const greet = () => {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 12) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  };

  const todayStr = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const timeStr = now ? now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '--:--:--';

  // Compute display rates: 1 USD = X CNY, 1 EUR = X CNY
  const usdCny = rates.find(r => r.from_currency === 'CNY' && r.to_currency === 'USD');
  const eurCny = rates.find(r => r.from_currency === 'CNY' && r.to_currency === 'EUR');
  const usdRate = usdCny ? (1 / usdCny.rate) : null;
  const eurRate = eurCny ? (1 / eurCny.rate) : null;
  const usdTrend = usdCny?.trend ?? 'flat';
  const eurTrend = eurCny?.trend ?? 'flat';

  const trendIcon = (trend: 'up' | 'down' | 'flat') => {
    if (trend === 'up') return <ArrowUp className="h-3 w-3 text-red-500 inline" />;
    if (trend === 'down') return <ArrowDown className="h-3 w-3 text-green-500 inline" />;
    return <Minus className="h-3 w-3 text-muted-foreground inline" />;
  };

  const handleTodoAction = (todo: Todo) => {
    if (todo.action_type === 'confirm') {
      apiCall(`/api/todos/${todo.id}/complete`, 'POST').then(() => loadData());
    } else if (todo.link_url) {
      router.push(todo.link_url);
    }
  };

  const markReminderRead = async (id: string) => {
    await apiCall(`/api/reminders/${id}/read`, 'POST');
    loadData();
  };

  const quickStats = summary?.quick_stats;
  const stats = [
    { label: '在售店铺', value: quickStats?.active_stores ?? 0, icon: Store },
    { label: '在售产品', value: quickStats?.active_products ?? 0, icon: Boxes },
    { label: '本周新建货件', value: quickStats?.week_shipments ?? 0, icon: Package },
    { label: '待映射SKU', value: quickStats?.pending_mapping_skus ?? 0, icon: AlertTriangle },
  ];

  return (
    <div className="space-y-4">
      {/* 顶部问候条 */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{greet()} 👋</h1>
          <p className="text-sm text-muted-foreground">
            {todayStr} <span className="font-mono text-primary">{timeStr}</span>
          </p>
        </div>
        <div className="flex items-center gap-4">
          {/* 汇率展示 */}
          <div className="flex items-center gap-3 text-sm">
            {usdRate !== null && (
              <span className="flex items-center gap-1">
                <span className="text-muted-foreground">USD/CNY</span>
                <span className="font-mono font-medium">{usdRate.toFixed(4)}</span>
                {trendIcon(usdTrend)}
              </span>
            )}
            {eurRate !== null && (
              <span className="flex items-center gap-1">
                <span className="text-muted-foreground">EUR/CNY</span>
                <span className="font-mono font-medium">{eurRate.toFixed(4)}</span>
                {trendIcon(eurTrend)}
              </span>
            )}
          </div>
          {/* 待办/提醒 */}
          <div className="flex gap-3 border-l pl-4">
            <button
              onClick={() => router.push('/todos')}
              className="text-sm text-primary hover:underline"
            >
              待办 {summary?.todo_count ?? 0}
            </button>
            <span className="text-muted-foreground">·</span>
            <button
              onClick={() => router.push('/reminders')}
              className="text-sm text-primary hover:underline"
            >
              未读提醒 {summary?.reminder_unread_count ?? 0}
            </button>
          </div>
        </div>
      </div>

      {/* 我的待办 + 提醒 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 待办区（2/3） */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <h2 className="text-base font-semibold">我的待办</h2>
            <Button variant="ghost" size="sm" onClick={() => router.push('/todos')}>
              查看全部 <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">加载中...</p>
            ) : (summary?.todos || []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">暂无待办，一切就绪</p>
            ) : (summary?.todos || []).map((todo) => (
              <div key={todo.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{todo.title}</p>
                  {todo.subtitle && <p className="text-xs text-muted-foreground truncate">{todo.subtitle}</p>}
                </div>
                <Button size="sm" variant="outline" onClick={() => handleTodoAction(todo)}>
                  {todo.action_type === 'confirm' ? <Check className="h-4 w-4 mr-1" /> : <ExternalLink className="h-4 w-4 mr-1" />}
                  {todo.action_type === 'confirm' ? '完成' : '去处理'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 提醒区（1/3） */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <h2 className="text-base font-semibold">提醒</h2>
            <Button variant="ghost" size="sm" onClick={() => router.push('/reminders')}>
              全部 <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">加载中...</p>
            ) : (summary?.reminders || []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">暂无提醒</p>
            ) : (summary?.reminders || []).map((rem) => (
              <div key={rem.id} className="flex items-start justify-between gap-2 rounded-lg border p-3 cursor-pointer hover:bg-muted/50"
                onClick={() => markReminderRead(rem.id)}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{rem.title}</p>
                  {rem.content && <p className="text-xs text-muted-foreground truncate">{rem.content}</p>}
                  <p className="text-[10px] text-muted-foreground mt-0.5">{formatDateTime(rem.created_at)}</p>
                </div>
                <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-1.5" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* 进行中货件 */}
      <Card>
        <CardHeader className="pb-2">
          <h2 className="text-base font-semibold">进行中货件</h2>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="text-left p-2 font-medium">单号</th>
                  <th className="text-left p-2 font-medium">店铺</th>
                  <th className="text-left p-2 font-medium">状态</th>
                  <th className="text-right p-2 font-medium">箱数</th>
                  <th className="text-left p-2 font-medium">创建时间</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="text-center py-4 text-muted-foreground">加载中...</td></tr>
                ) : (summary?.active_shipments || []).length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-4 text-muted-foreground">暂无进行中货件</td></tr>
                ) : (summary?.active_shipments || []).map((s) => (
                  <tr key={s.id} className="border-b hover:bg-muted/30 cursor-pointer"
                    onClick={() => router.push(`/fba-shipments/${s.id}`)}>
                    <td className="p-2 font-medium text-primary">{s.shipment_no}</td>
                    <td className="p-2">{s.shop?.name || '-'}</td>
                    <td className="p-2">
                      <Badge variant={(statusLabels[s.status]?.variant || 'secondary') as 'default' | 'secondary' | 'destructive' | 'outline'}>
                        {statusLabels[s.status]?.label || s.status}
                      </Badge>
                    </td>
                    <td className="p-2 text-right">{s.total_boxes ?? 0}</td>
                    <td className="p-2 text-muted-foreground">{formatDateTime(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 数据速览 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-3 p-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <s.icon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
