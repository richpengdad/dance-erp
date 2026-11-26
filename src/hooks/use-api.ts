'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ApiResponse, PaginatedData } from '@/lib/types';

export function useApiList<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {}
) {
  const [data, setData] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      query.set('page', String(page));
      query.set('pageSize', String(pageSize));
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '' && value !== null) {
          query.set(key, String(value));
        }
      }
      const res = await fetch(`${endpoint}?${query.toString()}`, {
        credentials: 'same-origin',
        headers: (() => {
          const h: Record<string, string> = {};
          const uid = getUserIdFromStorage();
          if (uid) h['x-user-id'] = uid;
          return h;
        })(),
      });
      const json: ApiResponse<PaginatedData<T>> = await res.json();
      if (json.success && json.data) {
        setData(json.data.items);
        setTotal(json.data.total);
      } else {
        setError(json.error || '请求失败');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, pageSize, JSON.stringify(params), refreshKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const refresh = useCallback(() => setRefreshKey(k => k + 1), []);

  return { data, total, loading, error, page, pageSize, setPage, refresh, fetchData };
}

export function getUserIdFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('erp_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.user?.id || null;
    }
  } catch { /* ignore */ }
  return null;
}

export async function apiCall<T = unknown>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown
): Promise<ApiResponse<T>> {
  try {
    const options: RequestInit = { method, headers: {}, credentials: 'same-origin' };
    const userId = getUserIdFromStorage();
    if (userId) {
      (options.headers as Record<string, string>)['x-user-id'] = userId;
    }
    if (body !== undefined) {
      (options.headers as Record<string, string>)['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const res = await fetch(endpoint, options);
    return await res.json() as ApiResponse<T>;
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}
