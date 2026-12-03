import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId } from '@/lib/auth';
import { verifyPassword, hashPassword } from '@/lib/password';

export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const body = await request.json();
    const { old_password, new_password, confirm_password } = body;

    if (!old_password || !new_password || !confirm_password) {
      return fail('请填写完整密码信息', 400);
    }

    if (new_password !== confirm_password) {
      return fail('两次输入的新密码不一致', 400);
    }

    // Password rules: length >= 8, must contain letters and numbers
    if (new_password.length < 8) {
      return fail('新密码长度不能少于8位', 400);
    }
    if (!/[a-zA-Z]/.test(new_password) || !/[0-9]/.test(new_password)) {
      return fail('新密码必须包含字母和数字', 400);
    }

    if (old_password === new_password) {
      return fail('新密码不能与旧密码相同', 400);
    }

    const supabase = getSupabaseClient();

    // Fetch current user's password hash
    const { data: user, error: userError } = await supabase
      .from('sys_users')
      .select('id, password_hash')
      .eq('id', userId)
      .maybeSingle();

    if (userError) throw new Error(userError.message);
    if (!user) return fail('用户不存在', 404);

    // Verify old password
    const { valid: isMatch } = await verifyPassword(old_password, user.password_hash);
    if (!isMatch) {
      return fail('原密码不正确', 400);
    }

    // Hash new password with bcrypt
    const hashedPassword = await hashPassword(new_password);

    const { error: updateError } = await supabase
      .from('sys_users')
      .update({ password_hash: hashedPassword })
      .eq('id', userId);

    if (updateError) throw new Error(updateError.message);

    return ok(null, '密码修改成功');
  } catch (e) {
    const msg = e instanceof Error ? e.message : '修改密码失败';
    return fail(msg, 500);
  }
}
