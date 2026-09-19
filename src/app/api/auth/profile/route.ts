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

    // Get user's allowed menu paths via role_menus
    const { data: roleMenus } = await supabase
      .from('user_roles')
      .select('role_id')
      .eq('user_id', userId);

    const roleIds = (roleMenus || []).map((r: { role_id: string }) => r.role_id);

    let allowedPaths: string[] = [];
    let isSuperAdmin = false;

    if (roleIds.includes('r-admin')) {
      // Super admin: all menus
      isSuperAdmin = true;
      const { data: allMenus } = await supabase.from('menus').select('path').not('path', 'is', null);
      allowedPaths = (allMenus || []).map((m: { path: string }) => m.path);
    } else if (roleIds.length > 0) {
      // Get menu IDs for user's roles
      const { data: rmData } = await supabase
        .from('role_menus')
        .select('menu_id')
        .in('role_id', roleIds);

      const menuIds = [...new Set((rmData || []).map((rm: { menu_id: string }) => rm.menu_id))];

      if (menuIds.length > 0) {
        // Get menu details
        const { data: menuRows } = await supabase
          .from('menus')
          .select('id, path, parent_id')
          .in('id', menuIds);

        const menus = (menuRows || []) as { id: string; path: string; parent_id: string | null }[];
        allowedPaths = menus.map((m) => m.path).filter(Boolean);

        // Also get parent menus for sidebar visibility
        const parentIds = [...new Set(menus.map(m => m.parent_id).filter(Boolean))] as string[];
        if (parentIds.length > 0) {
          const { data: parentMenus } = await supabase
            .from('menus')
            .select('id, path')
            .in('id', parentIds);
          for (const p of (parentMenus || []) as { id: string; path: string }[]) {
            if (p.path && !allowedPaths.includes(p.path)) allowedPaths.push(p.path);
          }
        }
      }
    }

    return ok({ ...data, allowed_menu_paths: allowedPaths, is_super_admin: isSuperAdmin });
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
