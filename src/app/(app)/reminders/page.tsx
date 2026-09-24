'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, BellOff, Check, ExternalLink, Search } from 'lucide-react';
import { apiCall } from '@/hooks/use-api';
import type { Reminder } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { formatDateTime } from '@/lib/utils';

export default function RemindersPage() {
  const router = useRouter();
  const [items, setItems] = useState<Reminder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<'unread' | 'all'>('unread');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (filter === 'unread') params.set('is_read', 'false');
      const res = await apiCall<{ items: Reminder[]; total: number }>(`/api/reminders?${params}`);
      if (res.data) {
        setItems(res.data.items || []);
        setTotal(res.data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => { loadData(); }, [loadData]);

  const markRead = async (id: string) => {
    await apiCall(`/api/reminders/${id}/read`, 'POST');
    loadData();
  };

  const markAllRead = async () => {
    if (!confirm('确认将所有未读提醒标记为已读？')) return;
    await apiCall('/api/reminders/read-all', 'POST');
    loadData();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">提醒</h1>
        <div className="flex items-center gap-2">
          <Button
            variant={filter === 'unread' ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setFilter('unread'); setPage(1); }}
          >
            未读
          </Button>
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setFilter('all'); setPage(1); }}
          >
            全部
          </Button>
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <Check className="h-4 w-4 mr-1" />全部已读
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="sticky top-0 z-20 bg-muted/80 shadow-sm">
              <TableRow>
                <TableHeader className="w-8" />
                <TableHeader>标题</TableHeader>
                <TableHeader>内容</TableHeader>
                <TableHeader className="w-40">时间</TableHeader>
                <TableHeader className="w-20">操作</TableHeader>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">加载中...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  <BellOff className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  暂无提醒
                </TableCell></TableRow>
              ) : items.map((item) => (
                <TableRow key={item.id} className={!item.is_read ? 'font-medium' : 'text-muted-foreground'}>
                  <TableCell className="py-3">
                    {!item.is_read && <span className="block h-2 w-2 rounded-full bg-primary" />}
                  </TableCell>
                  <TableCell className="py-3">{item.title}</TableCell>
                  <TableCell className="py-3 max-w-xs truncate">{item.content || '-'}</TableCell>
                  <TableCell className="py-3 text-sm text-muted-foreground">{formatDateTime(item.created_at)}</TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      {!item.is_read && (
                        <Button variant="ghost" size="sm" onClick={() => markRead(item.id)}>已读</Button>
                      )}
                      {item.link_url && (
                        <Button variant="ghost" size="sm" onClick={() => router.push(item.link_url!)}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {total > 20 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">共 {total} 条</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>上一页</Button>
            <Button variant="outline" size="sm" disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>下一页</Button>
          </div>
        </div>
      )}
    </div>
  );
}
