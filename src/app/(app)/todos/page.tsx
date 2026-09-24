'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ListTodo, ExternalLink, Check, Eye } from 'lucide-react';
import { apiCall } from '@/hooks/use-api';
import type { Todo } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { formatDateTime } from '@/lib/utils';
import { TodoActionDialog } from '@/components/layout/todo-action-dialog';

const priorityConfig: Record<string, { label: string; variant: 'destructive' | 'default' | 'secondary' }> = {
  high: { label: '高', variant: 'destructive' },
  medium: { label: '中', variant: 'default' },
  low: { label: '低', variant: 'secondary' },
};

const actionLabels: Record<string, string> = {
  confirm: '完成',
  link: '去处理',
  form: '去处理',
};

export default function TodosPage() {
  const router = useRouter();
  const [items, setItems] = useState<Todo[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'completed' | 'ignored' | 'all'>('pending');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      params.set('status', statusFilter === 'all' ? 'all' : statusFilter);
      if (typeFilter) params.set('type', typeFilter);
      if (search) params.set('search', search);
      const res = await apiCall<{ items: Todo[]; total: number }>(`/api/todos?${params}`);
      if (res.data) {
        setItems(res.data.items || []);
        setTotal(res.data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, search]);

  useEffect(() => { loadData(); }, [loadData]);

  const completeTodo = async (id: string) => {
    const res = await apiCall(`/api/todos/${id}/complete`, 'POST');
    if (res.error) { alert(res.error); return; }
    loadData();
  };

  const ignoreTodo = async (id: string) => {
    if (!confirm('确认忽略此待办？')) return;
    const res = await apiCall(`/api/todos/${id}/ignore`, 'POST');
    if (res.error) { alert(res.error); return; }
    loadData();
  };

  const handleAction = (todo: Todo) => {
    if (todo.action_type === 'confirm') {
      completeTodo(todo.id);
    } else if (todo.action_type === 'link') {
      const url = (todo.link_url || '/todos') + (todo.link_url?.includes('?') ? '&' : '?') + `todoId=${todo.id}`;
      router.push(url);
    } else if (todo.action_type === 'form') {
      // Navigate to detail with form dialog
      const url = `${todo.link_url || '/todos'}?todoId=${todo.id}&action=form`;
      router.push(url);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">待办</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {(['pending', 'completed', 'ignored', 'all'] as const).map((s) => (
            <Button
              key={s}
              variant={statusFilter === s ? 'default' : 'outline'}
              size="sm"
              onClick={() => { setStatusFilter(s); setPage(1); }}
            >
              {s === 'pending' ? '未完成' : s === 'completed' ? '已完成' : s === 'ignored' ? '已忽略' : '全部'}
            </Button>
          ))}
          <Input
            placeholder="搜索标题..."
            className="w-40"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); loadData(); } }}
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-muted-foreground">加载中...</div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <ListTodo className="h-12 w-12 text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">暂无待办</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((todo) => {
            const isDone = todo.status !== 'pending';
            const ctx = todo.context as Record<string, unknown> | null;
            return (
              <Card key={todo.id} className={isDone ? 'opacity-60' : ''}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`h-2.5 w-2.5 rounded-full ${todo.status === 'pending' ? 'bg-primary' : todo.status === 'completed' ? 'bg-green-500' : 'bg-muted-foreground'}`} />
                        <span className="font-medium">{todo.title}</span>
                        {todo.priority && priorityConfig[todo.priority] && (
                          <Badge variant={priorityConfig[todo.priority].variant} className="text-[10px] px-1.5 py-0">
                            {priorityConfig[todo.priority].label}
                          </Badge>
                        )}
                      </div>
                      {todo.subtitle && (
                        <p className="text-sm text-muted-foreground mb-1">{todo.subtitle}</p>
                      )}
                      {ctx?.store_name ? (
                        <p className="text-xs text-muted-foreground">店铺: {String(ctx.store_name)}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground mt-1">
                        创建于 {formatDateTime(todo.created_at)}
                        {todo.due_at && (
                          <span className={`ml-2 ${new Date(todo.due_at) < new Date() ? 'text-destructive font-medium' : ''}`}>
                            · 截止 {formatDateTime(todo.due_at)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {todo.status === 'pending' && (
                        <>
                          <Button size="sm" onClick={() => handleAction(todo)}>
                            {todo.action_type === 'confirm' ? (
                              <><Check className="h-4 w-4 mr-1" />{actionLabels[todo.action_type]}</>
                            ) : (
                              <><ExternalLink className="h-4 w-4 mr-1" />{actionLabels[todo.action_type]}</>
                            )}
                          </Button>
                          {todo.action_type !== 'confirm' && (
                            <Button size="sm" variant="outline" onClick={() => completeTodo(todo.id)}>
                              <Check className="h-4 w-4" />
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => ignoreTodo(todo.id)}>
                            忽略
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {total > 20 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">共 {total} 条</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>上一页</Button>
            <Button variant="outline" size="sm" disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>下一页</Button>
          </div>
        </div>
      )}

      <TodoActionDialog />
    </div>
  );
}
