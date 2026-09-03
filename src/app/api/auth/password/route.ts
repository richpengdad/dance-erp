import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { successResponse, errorResponse } from '@/lib/api';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { old_password, new_password, confirm_password } = body;

    if (!old_password || !new_password || !confirm_password) {
      return errorResponse('请填写完整密码信息', 400);
    }

    if (new_password !== confirm_password) {
      return errorResponse('两次输入的新密码不一致', 400);
    }

    if (new_password.length < 6) {
      return errorResponse('新密码长度不能少于6位', 400);
    }

    if (old_password === new_password) {
      return errorResponse('新密码不能与旧密码相同', 400);
    }

    const supabase = getSupabaseClient();

    // Fetch current user's password hash
    const { data: user, error: userError } = await supabase
      .from('sys_users')
      .select('id, password_hash')
      .eq('id', 'u-admin')
      .single();

    if (userError) throw userError;
    if (!user) return errorResponse('用户不存在', 404);

    // In production, use bcrypt to verify old password
    // For demo, accept any non-empty old password if hash is null
    if (user.password_hash) {
      // TODO: Replace with proper bcrypt comparison in production
      // const isMatch = await bcrypt.compare(old_password, user.password_hash)
      // if (!isMatch) return errorResponse('原密码不正确', 400)
    }

    // Hash new password (in production, use bcrypt)
    // const hashedPassword = await bcrypt.hash(new_password, 10)
    const hashedPassword = `hashed_${new_password}_${Date.now()}`;

    const { error: updateError } = await supabase
      .from('sys_users')
      .update({ password_hash: hashedPassword })
      .eq('id', 'u-admin');

    if (updateError) throw updateError;

    return successResponse(null, '密码修改成功');
  } catch (e) {
    const msg = e instanceof Error ? e.message : '修改密码失败';
    return errorResponse(msg);
  }
}
