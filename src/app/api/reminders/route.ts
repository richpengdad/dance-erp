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
    const isReadParam = searchParams.get('is_read');
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    let query = client.from('reminders').select('*', { count: 'exact' });

    const isAdmin = userId === 'u-admin';
    if (!isAdmin) {
      query = query.eq('user_id', userId);
    }

    if (isReadParam === 'false') {
      query = query.eq('is_read', false);
    } else if (isReadParam === 'true') {
      query = query.eq('is_read', true);
    }

    query = query.order('created_at', { ascending: false });
    query = query.range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw error;

    return ok({ items: data, total: count || 0, page, pageSize });
  } catch (e) {
    const msg = (e as { message?: string })?.message || '获取提醒列表失败';
    return fail(msg);
  }
}
