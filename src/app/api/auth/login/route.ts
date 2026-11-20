import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { verifyPassword } from '@/lib/password';

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();
    const { username, password } = body;

    if (!username || !password) {
      return fail('登陆名和密码为必填项');
    }

    // Query user by username or email
    const { data: user, error } = await client
      .from('sys_users')
      .select('id, username, email, display_name, is_active, password_hash')
      .or(`username.eq.${username},email.eq.${username}`)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!user) return fail('登陆名或密码错误', 401);
    if (!user.is_active) return fail('账号已停用，请联系管理员', 403);

    // Verify password using bcrypt
    const isMatch = await verifyPassword(password, user.password_hash);
    if (!isMatch) {
      return fail('登陆名或密码错误', 401);
    }

    // Update last login time
    await client
      .from('sys_users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', user.id);

    // Get user's stores (with company info as store attribute)
    const { data: userStores } = await client
      .from('user_stores')
      .select('store_id, store:stores(id, name, company_id, company:companies(id, code, name))')
      .eq('user_id', user.id);

    // Get user's roles
    const { data: userRoles } = await client
      .from('user_roles')
      .select('role_id, roles(id, code, name)')
      .eq('user_id', user.id);

    const responseData = {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
      },
      stores: userStores || [],
      roles: userRoles || [],
    };

    // Set cookie and return
    const res = NextResponse.json({ success: true, data: responseData, message: '登录成功' });
    res.cookies.set('erp_user_id', user.id, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 86400, // 24 hours
    });
    return res;
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
