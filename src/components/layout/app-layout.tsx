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
  const [companies, setCompanies] = useState<{ id: string; name: string; is_default: boolean }[]>([]);
  const [currentCompanyId, setCurrentCompanyId] = useState<string>('');

  useEffect(() => {
    const loggedIn = localStorage.getItem('erp_logged_in');
    if (!loggedIn) {
      router.replace('/login');
      return;
    }
    setAuthChecked(true);
    // Fetch user's companies
    fetch('/api/auth/profile')
      .then(res => res.json())
      .then(res => {
        if (res.success && res.data?.user_companies) {
          const comps = res.data.user_companies.map((uc: { company_id: string; is_default: boolean; companies: { id: string; name: string } }) => ({
            id: uc.companies.id,
            name: uc.companies.name,
            is_default: uc.is_default,
          }));
          setCompanies(comps);
          const defaultComp = comps.find((c: { is_default: boolean }) => c.is_default);
          setCurrentCompanyId(defaultComp?.id || comps[0]?.id || '');
        }
      })
      .catch(() => { /* ignore */ });
  }, [router]);

  const handleCompanyChange = async (companyId: string) => {
    setCurrentCompanyId(companyId);
    // Update default company in backend
    try {
      await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ default_company_id: companyId }),
      });
    } catch { /* ignore */ }
  };

  if (!authChecked) return null;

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
    dashboard: '工作台',
  };

  // Build breadcrumb items from path segments
  // For /system/companies -> [系统管理, 公司主体]
  // For /platform/stores -> [平台店铺, 店铺管理]
  // For /dashboard -> [工作台]
  const breadcrumbItems: { label: string; href?: string }[] = [];
  if (segments.length === 0 || segments[0] === 'dashboard') {
    breadcrumbItems.push({ label: '工作台', href: '/dashboard' });
  } else {
    // First segment = top-level menu name
    const topLevelLabel = breadcrumbLabels[segments[0]] || segments[0];
    const topLevelPath = `/${segments[0]}`;
    breadcrumbItems.push({ label: topLevelLabel, href: topLevelPath });
    // Intermediate segments (between first and last)
    for (let i = 1; i < segments.length - 1; i++) {
      const seg = segments[i];
      breadcrumbItems.push({ label: pageTitles[seg] || breadcrumbLabels[seg] || seg });
    }
    // Last segment = current page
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
          <div className="flex items-center gap-3">
            {companies.length > 0 && (
              <select
                value={currentCompanyId}
                onChange={(e) => handleCompanyChange(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm max-w-[200px] truncate"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </div>
        </header>
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
