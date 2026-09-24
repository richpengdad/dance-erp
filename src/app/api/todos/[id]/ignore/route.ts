import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { id } = await params;
    const client = getSupabaseClient();
    const now = new Date().toISOString();

    const { data, error } = await client
      .from('todos')
      .update({ status: 'ignored', updated_at: now })
      .eq('id', id)
      .eq('status', 'pending')
      .select()
      .single();
    if (error) throw error;
    if (!data) return fail('待办不存在或已完成');

    return ok(data, '待办已忽略');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '忽略待办失败';
    return fail(msg);
  }
}
