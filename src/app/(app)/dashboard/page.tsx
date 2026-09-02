'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Tag, Store, Package, Users, TrendingUp, DollarSign, Activity } from 'lucide-react';
import type { ApiResponse } from '@/lib/types';

interface StatsData {
  companies: number;
  brands: number;
  stores: number;
  products: number;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<StatsData>({ companies: 0, brands: 0, stores: 0, products: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/dashboard/stats');
        const json: ApiResponse<StatsData> = await res.json();
        if (json.success && json.data) setStats(json.data);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const cards = [
    { label: '公司主体', value: stats.companies, icon: Building2, href: '/system/companies', color: 'text-blue-500' },
    { label: '品牌数量', value: stats.brands, icon: Tag, href: '/system/brands', color: 'text-violet-500' },
    { label: '店铺数量', value: stats.stores, icon: Store, href: '/platform/stores', color: 'text-emerald-500' },
    { label: '产品总数', value: stats.products, icon: Package, href: '/products/list', color: 'text-amber-500' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">工作台</h1>
        <p className="mt-1 text-sm text-muted-foreground">舞蹈服饰跨境电商 ERP 管理系统概览</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="group rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{card.label}</p>
                <p className="mt-2 text-3xl font-bold">
                  {loading ? <span className="inline-block h-8 w-12 animate-pulse rounded bg-muted" /> : card.value}
                </p>
              </div>
              <card.icon className={`h-10 w-10 ${card.color}`} />
            </div>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">快捷操作</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/system/companies" className="rounded-lg border border-border p-3 text-sm hover:bg-accent">
              新增公司
            </Link>
            <Link href="/platform/stores" className="rounded-lg border border-border p-3 text-sm hover:bg-accent">
              新增店铺
            </Link>
            <Link href="/products/list" className="rounded-lg border border-border p-3 text-sm hover:bg-accent">
              产品同步
            </Link>
            <Link href="/products/pricing" className="rounded-lg border border-border p-3 text-sm hover:bg-accent">
              定价模拟
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">币种汇率</h2>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">CNY → USD</span><span className="font-mono font-medium">0.1390</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">CNY → EUR</span><span className="font-mono font-medium">0.1280</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">CNY → GBP</span><span className="font-mono font-medium">0.1090</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">CNY → JPY</span><span className="font-mono font-medium">20.85</span></div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">系统状态</h2>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">平台对接</span>
              <span className="inline-flex items-center gap-1 text-emerald-500"><span className="h-2 w-2 rounded-full bg-emerald-500" />7 个平台</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">中台同步</span>
              <span className="inline-flex items-center gap-1 text-emerald-500"><span className="h-2 w-2 rounded-full bg-emerald-500" />正常</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">系统版本</span>
              <span className="font-mono">v1.0.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
