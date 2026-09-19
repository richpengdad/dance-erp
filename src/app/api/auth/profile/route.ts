import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('sys_users')
      .select(`
        id, username, email, phone, display_name,
        is_active, last_login_at, created_at, updated_at,
        user_stores (
          store_id,
          store:stores ( id, name, platform_id, platform:platforms ( id, name, icon ), company:companies ( id, code, name ) )
        )
      `)
      .eq('id', userId)
      .single();

    if (error) throw error;
    if (!data) return fail('用户不存在', 404);

    return ok(data);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '获取用户信息失败';
    return fail(msg);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const body = await request.json();
    const { display_name, email, phone } = body;

    if (!display_name && !email && !phone) {
      return fail('请至少提供一项要修改的字段', 400);
    }

    const supabase = getSupabaseClient();
    const updateData: Record<string, string> = {};
    if (display_name !== undefined) updateData.display_name = display_name;
    if (email !== undefined) updateData.email = email;
    if (phone !== undefined) updateData.phone = phone;

    const { data, error } = await supabase
      .from('sys_users')
      .update(updateData)
      .eq('id', userId)
      .select('id, username, email, phone, display_name')
      .single();

    if (error) throw error;
    return ok(data, '个人信息已更新');
  } catch (e) {
    const msg = e instanceof Error ? e.message : '更新失败';
    return fail(msg);
  }
}
