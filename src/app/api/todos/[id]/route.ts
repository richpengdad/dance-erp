import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { id } = await params;
    const client = getSupabaseClient();
    const { data, error } = await client.from('todos').select('*').eq('id', id).single();
    if (error) throw error;
    if (!data) return fail('待办不存在', 404);

    const isAdmin = userId === 'u-admin';
    if (!isAdmin && data.user_id !== userId) {
      return fail('无权访问', 403);
    }

    return ok(data);
  } catch (e) {
    const msg = (e as { message?: string })?.message || '获取待办失败';
    return fail(msg);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { id } = await params;
    const body = await request.json();
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('todos')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;

    return ok(data, '待办更新成功');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '更新待办失败';
    return fail(msg);
  }
}
