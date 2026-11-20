import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'pending';
    const type = searchParams.get('type') || '';
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    let query = client.from('todos').select('*', { count: 'exact' });

    // 权限：非管理员只能看自己的
    const isAdmin = userId === 'u-admin';
    if (!isAdmin) {
      query = query.eq('user_id', userId);
    }

    if (status !== 'all') {
      query = query.eq('status', status);
    }
    if (type) {
      query = query.eq('type', type);
    }
    if (search) {
      query = query.ilike('title', `%${search}%`);
    }

    // B7: fetch all matching records, sort by priority order in memory, then paginate
    const { data, error, count } = await query;
    if (error) throw error;

    const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
    const sorted = (data || []).slice().sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
      const pa = priorityOrder[(a.priority as string) || 'low'] ?? 3;
      const pb = priorityOrder[(b.priority as string) || 'low'] ?? 3;
      if (pa !== pb) return pa - pb;
      // secondary sort: created_at ascending
      return new Date(a.created_at as string).getTime() - new Date(b.created_at as string).getTime();
    });

    const paged = sorted.slice((page - 1) * pageSize, page * pageSize);

    return ok({ items: paged, total: count || 0, page, pageSize });
  } catch (e) {
    const msg = (e as { message?: string })?.message || '获取待办列表失败';
    return fail(msg);
  }
}
