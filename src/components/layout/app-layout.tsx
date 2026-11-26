'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { AppSidebar } from './app-sidebar';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [dynamicTitle, setDynamicTitle] = useState('');

  useEffect(() => {
    const loggedIn = localStorage.getItem('erp_logged_in');
    if (!loggedIn) {
      router.replace('/login');
      return;
    }
    setAuthChecked(true);
  }, [router]);

  // Fetch dynamic title for detail pages (e.g., FBA shipment name)
  useEffect(() => {
    const segments = pathname.split('/').filter(Boolean);
    if (segments[0] === 'fba-shipments' && segments.length > 1) {
      fetch(`/api/fba-shipments/${segments[1]}`, { credentials: 'same-origin' })
        .then(res => res.json())
        .then(res => {
          if (res.success && res.data) {
            setDynamicTitle(res.data.plan_name || res.data.shipment_no || '发货详情');
          } else {
            setDynamicTitle('发货详情');
          }
        })
        .catch(() => setDynamicTitle('发货详情'));
    } else {
      setDynamicTitle('');
    }
  }, [pathname]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const segments = pathname.split('/').filter(Boolean);

  // Page title mapping
  const pageTitles: Record<string, string> = {
    dashboard: '工作台',
    companies: '公司主体',
    brands: '品牌管理',
    platforms: '平台管理',
    users: '用户管理',
    roles: '角色权限',
    stores: '店铺管理',
    list: '产品管理',
    'store-products': '店铺产品',
    'channel-overview': '渠道总览',
    'brand-inventory': '品牌货盘',
    materials: '素材管理',
    pricing: '定价引擎',
    'package-boxes': '包装盒管理',
    'fba-shipments': 'FBA发货',
    temu: 'Temu 运营',
    'import-logs': '导入记录',
    cpc: 'CPC 资质',
    todos: '待办',
    reminders: '提醒',
    profile: '个人中心',
  };

  const breadcrumbLabels: Record<string, string> = {
    system: '系统管理',
    platform: '平台店铺',
    products: '产品中心',
    'fba-shipments': '发货中心',
    temu: '发货中心',
    'import-logs': '导入记录',
    quality: '资质中心',
  };

  let title = '工作台';
  if (segments.length > 0) {
    const lastSeg = segments[segments.length - 1];
    // If last segment looks like a UUID, use dynamic title or parent label
    if (segments[0] === 'fba-shipments' && segments.length > 1 && dynamicTitle) {
      title = dynamicTitle;
    } else {
      title = pageTitles[lastSeg] || lastSeg;
    }
  }
  if (segments.length === 1) {
    title = pageTitles[segments[0]] || breadcrumbLabels[segments[0]] || segments[0];
  }

  // Build breadcrumb items
  const breadcrumbItems: { label: string; href?: string }[] = [];
  if (segments.length === 0 || segments[0] === 'dashboard') {
    breadcrumbItems.push({ label: '工作台', href: '/dashboard' });
  } else if (segments[0] === 'fba-shipments') {
    // FBA shipments: 发货中心 > FBA发货 > [detail]
    breadcrumbItems.push({ label: '发货中心' });
    breadcrumbItems.push({ label: 'FBA发货', href: '/fba-shipments' });
    if (segments.length > 1 && dynamicTitle) {
      breadcrumbItems.push({ label: dynamicTitle });
    }
  } else {
    const topLevelLabel = breadcrumbLabels[segments[0]] || pageTitles[segments[0]] || segments[0];
    const topLevelPath = `/${segments[0]}`;
    breadcrumbItems.push({ label: topLevelLabel, href: topLevelPath });
    for (let i = 1; i < segments.length - 1; i++) {
      const seg = segments[i];
      breadcrumbItems.push({ label: pageTitles[seg] || breadcrumbLabels[seg] || seg });
    }
    if (segments.length > 1) {
      breadcrumbItems.push({ label: title });
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <AppSidebar />
      <div className="flex flex-col" style={{ marginLeft: '15rem' }}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/80 px-6 backdrop-blur">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {breadcrumbItems.map((item, i) => {
              const isLast = i === breadcrumbItems.length - 1;
              return (
                <span key={i} className="flex items-center gap-2">
                  {i > 0 && <ChevronRight className="h-4 w-4" />}
                  {isLast ? (
                    <span className="font-medium text-foreground">{item.label}</span>
                  ) : (
                    <Link href={item.href || '/dashboard'} className="hover:text-foreground">{item.label}</Link>
                  )}
                </span>
              );
            })}
          </div>
        </header>
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
