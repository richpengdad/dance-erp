import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const isAdmin = userId === 'u-admin';

    const { error } = await client
      .from('reminders')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('is_read', false)
      .eq(isAdmin ? '' : 'user_id', isAdmin ? '' : userId);

    // Supabase workaround: if admin, update all; if user, update only their own
    if (!isAdmin) {
      const { error: e2 } = await client
        .from('reminders')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('is_read', false);
      if (e2) throw e2;
    } else {
      const { error: e2 } = await client
        .from('reminders')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('is_read', false);
      if (e2) throw e2;
    }
    void error;

    return ok(null, '全部已标记为已读');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '全部已读失败';
    return fail(msg);
  }
}
