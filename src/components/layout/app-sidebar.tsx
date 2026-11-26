'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Store, Package, Globe, Link2, DollarSign, Image, Calculator, Settings, User, KeyRound, LogOut, ChevronDown, ChevronRight, Truck, Cog, ListTodo, Bell, LayoutGrid, FileText, Layers, ShieldCheck, FileBadge } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
    title: '平台店铺',
    items: [
      { title: '店铺管理', href: '/platform/stores', icon: Store },
    ],
  },
  {
    title: '产品中心',
    items: [
      { title: '产品管理', href: '/products/list', icon: Package },
      { title: '渠道总览', href: '/products/channel-overview', icon: LayoutGrid },
      { title: '品牌货盘', href: '/products/brand-inventory', icon: Layers },
      { title: '店铺产品', href: '/products/store-products', icon: Link2 },
      { title: '素材管理', href: '/products/materials', icon: Image },
      { title: '定价引擎', href: '/products/pricing', icon: Calculator },
    ],
  },
  {
    title: '发货中心',
    items: [
      { title: 'FBA 发货', href: '/fba-shipments', icon: Truck },
      { title: 'Temu 运营', href: '/temu', icon: Store },
    ],
  },
  {
    title: '资质中心',
    items: [
      { title: 'CPC 资质', href: '/quality/cpc', icon: FileBadge },
    ],
  },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userInfo, setUserInfo] = useState<{ display_name: string; email: string } | null>(null);
  const [allowedPaths, setAllowedPaths] = useState<string[] | null>(null);
  const [summary, setSummary] = useState({ todo_count: 0, reminder_unread_count: 0 });
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);

  // Load collapsed state from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('dance-erp.sidebar.collapsed');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setCollapsedGroups(parsed);
      }
    } catch { /* ignore */ }
  }, []);

  // Toggle group collapse
  const toggleGroup = (title: string) => {
    setCollapsedGroups(prev => {
      const next = prev.includes(title)
        ? prev.filter(t => t !== title)
        : [...prev, title];
      try { localStorage.setItem('dance-erp.sidebar.collapsed', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  // Groups whose item is the current page are force-expanded
  const forceExpandedGroups = new Set(
    navGroups
      .filter(g => g.items.some(item => pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))))
      .map(g => g.title)
  );

  const isGroupCollapsed = (title: string) =>
    collapsedGroups.includes(title) && !forceExpandedGroups.has(title);

  const fetchSummary = useCallback(async () => {
    try {
      const stored = localStorage.getItem('erp_user');
      let userId = '';
      if (stored) {
        try { userId = JSON.parse(stored).user?.id || ''; } catch { /* ignore */ }
      }
      const res = await fetch('/api/workbench/summary', {
        credentials: 'same-origin',
        headers: userId ? { 'x-user-id': userId } : {},
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setSummary({
            todo_count: json.data.todo_count || 0,
            reminder_unread_count: json.data.reminder_unread_count || 0,
          });
        }
      }
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('erp_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        setUserInfo({
          display_name: parsed.user?.display_name || '用户',
          email: parsed.user?.email || '',
        });
      }
    } catch { /* ignore */ }

    // Fetch allowed menu paths
    fetch('/api/auth/profile')
      .then(res => res.json())
      .then(res => {
        if (res.success && res.data) {
          setAllowedPaths(res.data.allowed_menu_paths || []);
          if (res.data.is_super_admin) {
            setAllowedPaths(null); // null = all menus visible
          }
        }
      })
      .catch(() => setAllowedPaths([]));

    // Fetch summary for badges
    fetchSummary();
    const timer = setInterval(fetchSummary, 30000);
    return () => clearInterval(timer);
  }, [fetchSummary]);

  const hasAccess = (href: string) => {
    if (allowedPaths === null) return true; // admin or not loaded yet
    if (!allowedPaths || allowedPaths.length === 0) return false;
    return allowedPaths.some(p => href === p || (p !== '/' && href.startsWith(p)));
  };

  const filteredNavGroups = navGroups
    .map(g => ({ ...g, items: g.items.filter(item => hasAccess(item.href)) }))
    .filter(g => g.items.length > 0);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      localStorage.removeItem('erp_user');
      localStorage.removeItem('erp_logged_in');
      router.push('/login');
    }
  };

  const displayName = userInfo?.display_name || '超级管理员';
  const displayEmail = userInfo?.email || 'admin@example.com';
  const initials = displayName.charAt(0).toUpperCase();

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
        {filteredNavGroups.map((group) => {
          const collapsed = isGroupCollapsed(group.title);
          const multiItem = group.items.length > 1;
          const hasActiveItem = group.items.some(item =>
            pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
          );
          return (
            <div key={group.title} className="mb-6">
              {multiItem ? (
                <button
                  onClick={() => toggleGroup(group.title)}
                  className={cn(
                    'mb-2 flex w-full items-center justify-between px-3 text-xs font-medium uppercase tracking-wider transition-colors',
                    hasActiveItem && collapsed ? 'text-primary' : 'text-muted-foreground hover:text-sidebar-foreground'
                  )}
                >
                  <span>{group.title}</span>
                  {collapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              ) : (
                <h3 className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </h3>
              )}
              {(!multiItem || !collapsed) && (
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
              )}
            </div>
          );
        })}
      </nav>
      {/* 快捷图标区（待办/提醒/系统管理） */}
      <div className="border-t border-sidebar-border px-4 py-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => router.push('/todos')}
            className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-95 ${
              pathname.startsWith('/todos')
                ? 'bg-primary text-primary-foreground'
                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            }`}
            title="待办"
          >
            <ListTodo className="h-[18px] w-[18px]" />
            {summary.todo_count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center px-1">
                {summary.todo_count > 99 ? '99+' : summary.todo_count}
              </span>
            )}
          </button>
          <button
            onClick={() => router.push('/reminders')}
            className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-95 ${
              pathname.startsWith('/reminders')
                ? 'bg-primary text-primary-foreground'
                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            }`}
            title="提醒"
          >
            <Bell className="h-[18px] w-[18px]" />
            {summary.reminder_unread_count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-destructive" />
            )}
          </button>
          <button
            onClick={() => router.push('/import-logs/store-products')}
            className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-95 ${
              pathname.startsWith('/import-logs')
                ? 'bg-primary text-primary-foreground'
                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            }`}
            title="导入记录"
          >
            <FileText className="h-[18px] w-[18px]" />
          </button>
          <button
            onClick={() => router.push('/system/companies')}
            className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-95 ${
              pathname.startsWith('/system')
                ? 'bg-primary text-primary-foreground'
                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            }`}
            title="系统管理"
          >
            <Cog className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
      <div className="border-t border-sidebar-border">
        <div className="px-4 py-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-all hover:bg-sidebar-accent">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-sm font-medium text-primary">
                  {initials}
                </div>
                <div className="flex flex-1 flex-col leading-tight overflow-hidden">
                  <span className="text-sm font-medium truncate">{displayName}</span>
                  <span className="text-xs text-muted-foreground truncate">{displayEmail}</span>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56 mb-2">
              <DropdownMenuLabel>我的账户</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile" className="flex items-center gap-2 cursor-pointer">
                  <User className="h-4 w-4" />
                  <span>个人中心</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/profile?tab=info" className="flex items-center gap-2 cursor-pointer">
                  <Settings className="h-4 w-4" />
                  <span>修改个人信息</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/profile?tab=password" className="flex items-center gap-2 cursor-pointer">
                  <KeyRound className="h-4 w-4" />
                  <span>修改密码</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="flex items-center gap-2 text-destructive focus:text-destructive cursor-pointer">
                <LogOut className="h-4 w-4" />
                <span>退出登录</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </aside>
  );
}
