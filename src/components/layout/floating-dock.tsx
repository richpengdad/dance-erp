'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, ListTodo, Settings } from 'lucide-react';

interface SummaryData {
  todo_count: number;
  reminder_unread_count: number;
}

export function FloatingDock() {
  const router = useRouter();
  const [summary, setSummary] = useState<SummaryData>({
    todo_count: 0,
    reminder_unread_count: 0,
  });

  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch('/api/workbench/summary');
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setSummary({
            todo_count: json.data.todo_count || 0,
            reminder_unread_count: json.data.reminder_unread_count || 0,
          });
        }
      }
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    fetchSummary();
    const timer = setInterval(fetchSummary, 30000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchSummary();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchSummary]);

  const hasActive = summary.todo_count > 0 || summary.reminder_unread_count > 0;

  return (
    <div
      className={`fixed bottom-4 left-4 z-50 flex items-center gap-1 rounded-full border shadow-lg bg-background ${
        hasActive ? 'border-primary/40' : 'border-border'
      }`}
    >
      {/* 待办 */}
      <button
        onClick={() => router.push('/todos')}
        className={`relative h-10 w-10 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 ${
          summary.todo_count > 0 ? 'text-primary' : 'text-muted-foreground'
        }`}
        title="待办"
      >
        <ListTodo className="h-5 w-5" />
        {summary.todo_count > 0 && (
          <span className="absolute -top-1 -right-1 h-4 min-w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center px-1">
            {summary.todo_count > 99 ? '99+' : summary.todo_count}
          </span>
        )}
      </button>

      {/* 提醒 */}
      <button
        onClick={() => router.push('/reminders')}
        className={`relative h-10 w-10 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 ${
          summary.reminder_unread_count > 0 ? 'text-primary' : 'text-muted-foreground'
        }`}
        title="提醒"
      >
        <Bell className="h-5 w-5" />
        {summary.reminder_unread_count > 0 && (
          <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-destructive" />
        )}
      </button>

      {/* 系统设置 */}
      <button
        onClick={() => router.push('/system')}
        className="h-10 w-10 rounded-full flex items-center justify-center text-muted-foreground transition-all duration-200 hover:text-foreground/80 active:scale-95"
        title="系统管理"
      >
        <Settings className="h-5 w-5" />
      </button>
    </div>
  );
}
