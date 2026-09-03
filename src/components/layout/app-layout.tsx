'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { AppSidebar } from './app-sidebar';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);
  const pageName = segments.length > 1 ? segments[segments.length - 1] : '工作台';

  const pageTitles: Record<string, string> = {
    dashboard: '工作台',
    companies: '公司主体',
    brands: '品牌管理',
    users: '用户管理',
    roles: '角色权限',
    platforms: '平台管理',
    stores: '店铺管理',
    list: '产品管理',
    'store-products': '店铺产品',
    currencies: '币种汇率',
    materials: '素材管理',
    pricing: '定价引擎',
    profile: '个人中心',
  };

  const title = pageTitles[pageName] || pageName;

  const breadcrumbLabels: Record<string, string> = {
    system: '系统管理',
    platform: '平台店铺',
    products: '产品中心',
    profile: '个人中心',
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <AppSidebar />
      <div className="flex flex-col" style={{ marginLeft: '15rem' }}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/80 px-6 backdrop-blur">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link href="/dashboard" className="hover:text-foreground">首页</Link>
            {segments.slice(1, -1).map((seg, i) => (
              <span key={i} className="flex items-center gap-2">
                <ChevronRight className="h-4 w-4" />
                <span className="capitalize">{breadcrumbLabels[seg] || seg}</span>
              </span>
            ))}
            <ChevronRight className="h-4 w-4" />
            <span className="font-medium text-foreground">{title}</span>
          </div>
          <div className="flex items-center gap-3">
            <select className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option>舞蹈服饰国际贸易有限公司</option>
            </select>
          </div>
        </header>
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
