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

    query = query.order('priority', { ascending: false }).order('created_at', { ascending: true });
    query = query.range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw error;

    return ok({ items: data, total: count || 0, page, pageSize });
  } catch (e) {
    const msg = (e as { message?: string })?.message || '获取待办列表失败';
    return fail(msg);
  }
}
