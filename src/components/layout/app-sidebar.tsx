'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Settings, Store, Package, Building2, Tag, Users, Shield, Globe, Link2, DollarSign, Image, Calculator } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: '概览',
    items: [{ title: '工作台', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    title: '系统管理',
    items: [
      { title: '公司主体', href: '/system/companies', icon: Building2 },
      { title: '品牌管理', href: '/system/brands', icon: Tag },
      { title: '用户管理', href: '/system/users', icon: Users },
      { title: '角色权限', href: '/system/roles', icon: Shield },
    ],
  },
  {
    title: '平台店铺',
    items: [
      { title: '平台管理', href: '/platform/platforms', icon: Globe },
      { title: '店铺管理', href: '/platform/stores', icon: Store },
    ],
  },
  {
    title: '产品中心',
    items: [
      { title: '产品管理', href: '/products/list', icon: Package },
      { title: '店铺产品', href: '/products/store-products', icon: Link2 },
      { title: '币种汇率', href: '/products/currencies', icon: DollarSign },
      { title: '素材管理', href: '/products/materials', icon: Image },
      { title: '定价引擎', href: '/products/pricing', icon: Calculator },
    ],
  },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
          DF
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">舞蹈服饰 ERP</span>
          <span className="text-xs text-muted-foreground">跨境电商管理系统</span>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.title} className="mb-6">
            <h3 className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {group.title}
            </h3>
            <div className="space-y-1">
              {group.items.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all',
                      isActive
                        ? 'bg-primary text-primary-foreground font-medium'
                        : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-accent text-sm font-medium">
            A
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-medium">超级管理员</span>
            <span className="text-xs text-muted-foreground">admin@example.com</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
