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
    const { data, error } = await client
      .from('reminders')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;

    return ok(data, '已标记为已读');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '标记已读失败';
    return fail(msg);
  }
}
