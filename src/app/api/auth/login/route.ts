import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();
    const { username, password } = body;

    if (!username || !password) {
      return fail('用户名和密码为必填项');
    }

    // Query user by username or email
    const { data: user, error } = await client
      .from('sys_users')
      .select('id, username, email, display_name, default_company_id, is_active, password_hash')
      .or(`username.eq.${username},email.eq.${username}`)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!user) return fail('用户名或密码错误', 401);
    if (!user.is_active) return fail('账号已停用，请联系管理员', 403);

    // Verify password (simple comparison - in production use bcrypt)
    // For demo: if password_hash is null, accept any password
    // If password_hash exists, compare directly (should use bcrypt in production)
    if (user.password_hash && user.password_hash !== password) {
      return fail('用户名或密码错误', 401);
    }

    // Update last login time
    await client
      .from('sys_users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', user.id);

    // Get user's companies
    const { data: userCompanies } = await client
      .from('user_companies')
      .select('company_id, is_default, companies(id, code, name)')
      .eq('user_id', user.id);

    // Get user's roles
    const { data: userRoles } = await client
      .from('user_roles')
      .select('role_id, roles(id, code, name)')
      .eq('user_id', user.id);

    return ok({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        default_company_id: user.default_company_id,
      },
      companies: userCompanies || [],
      roles: userRoles || [],
    }, '登录成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
