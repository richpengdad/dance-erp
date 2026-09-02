import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Menu } from '@/lib/types';

export async function GET() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.from('menus').select('*').order('sort_order', { ascending: true });
    if (error) throw new Error(error.message);

    // Build tree
    const menus = (data || []) as Menu[];
    const tree = buildMenuTree(menus);

    return ok({ tree, flat: menus });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

function buildMenuTree(menus: Menu[], parentId: string | null = null): Menu[] {
  return menus
    .filter((m) => m.parent_id === parentId)
    .map((m) => ({ ...m, children: buildMenuTree(menus, m.id) }));
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name) return fail('菜单名称为必填项');

    const { data, error } = await client.from('menus').insert({
      parent_id: body.parent_id || null,
      name: body.name,
      path: body.path || null,
      icon: body.icon || null,
      component: body.component || null,
      sort_order: body.sort_order || 0,
      type: body.type || 'menu',
      permission_code: body.permission_code || null,
      is_visible: body.is_visible ?? true,
    }).select();

    if (error) throw new Error(error.message);

    return ok(data[0] as Menu, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
