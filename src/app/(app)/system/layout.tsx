'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Tag, Users, Shield, Globe, Box, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const systemTabs = [
  { title: '公司主体', href: '/system/companies', icon: Building2 },
  { title: '品牌管理', href: '/system/brands', icon: Tag },
  { title: '平台管理', href: '/system/platforms', icon: Globe },
  { title: '用户管理', href: '/system/users', icon: Users },
  { title: '角色权限', href: '/system/roles', icon: Shield },
  { title: '包装盒管理', href: '/system/package-boxes', icon: Box },
  { title: '系统设置', href: '/system/settings', icon: Settings },
];

export default function SystemLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-4">
      <div className="border-b border-border">
        <nav className="flex gap-1 -mb-px">
          {systemTabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  'flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.title}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}
