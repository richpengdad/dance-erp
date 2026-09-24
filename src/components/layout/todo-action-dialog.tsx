'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiCall } from '@/hooks/use-api';
import type { Todo } from '@/lib/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export function TodoActionDialog() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const todoId = searchParams.get('todoId');
  const action = searchParams.get('action');
  const [todo, setTodo] = useState<Todo | null>(null);
  const [open, setOpen] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadTodo = useCallback(async () => {
    if (!todoId || action !== 'form') return;
    const res = await apiCall<Todo>(`/api/todos/${todoId}`);
    if (res.data) {
      setTodo(res.data);
      setOpen(true);
    }
  }, [todoId, action]);

  useEffect(() => {
    loadTodo();
  }, [loadTodo]);

  const handleSubmit = async () => {
    if (!todo || !todo.form_fields) return;
    // Validate required fields
    for (const field of todo.form_fields.fields) {
      if (field.required && !formValues[field.name]) {
        alert(`请填写「${field.label}」`);
        return;
      }
    }
    setSubmitting(true);
    const res = await apiCall(`/api/todos/${todo.id}/complete`, 'POST', { form_data: formValues });
    setSubmitting(false);
    if (res.error) {
      alert(res.error);
      return;
    }
    setOpen(false);
    // Clean URL params
    const url = new URL(window.location.href);
    url.searchParams.delete('todoId');
    url.searchParams.delete('action');
    router.replace(url.pathname + (url.search || ''));
    router.refresh();
  };

  const handleClose = () => {
    setOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete('todoId');
    url.searchParams.delete('action');
    router.replace(url.pathname + (url.search || ''));
  };

  if (!todo || !todo.form_fields) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); else setOpen(v); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{todo.title}</DialogTitle>
          {todo.subtitle && (
            <DialogDescription>{todo.subtitle}</DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4 py-2">
          {todo.form_fields.fields.map((field) => (
            <div key={field.name} className="space-y-1.5">
              <Label className="text-sm font-medium">
                {field.label}
                {field.required && <span className="text-destructive ml-0.5">*</span>}
              </Label>
              {field.type === 'select' && field.options ? (
                <Select
                  value={formValues[field.name] || ''}
                  onValueChange={(v) => setFormValues(prev => ({ ...prev, [field.name]: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={`请选择${field.label}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options.map((opt) => (
                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === 'number' ? (
                <Input
                  type="number"
                  value={formValues[field.name] || ''}
                  onChange={(e) => setFormValues(prev => ({ ...prev, [field.name]: e.target.value }))}
                  placeholder={`请输入${field.label}`}
                />
              ) : (
                <Textarea
                  rows={2}
                  value={formValues[field.name] || ''}
                  onChange={(e) => setFormValues(prev => ({ ...prev, [field.name]: e.target.value }))}
                  placeholder={`请输入${field.label}`}
                />
              )}
            </div>
          ))}
          {todo.form_fields.submit_hint && (
            <p className="text-xs text-muted-foreground">{todo.form_fields.submit_hint}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>取消</Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? '提交中...' : '提交'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
