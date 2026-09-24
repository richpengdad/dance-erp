import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const isAdmin = userId === 'u-admin';

    // 1. 待办计数 + 前5条未完成
    let todoQuery = client
      .from('todos')
      .select('*', { count: 'exact' })
      .eq('status', 'pending');
    if (!isAdmin) todoQuery = todoQuery.eq('user_id', userId);
    todoQuery = todoQuery.order('priority', { ascending: false }).order('created_at', { ascending: true }).limit(5);
    const { data: todos, count: todoCount, error: todoErr } = await todoQuery;
    if (todoErr) throw new Error(`todos: ${todoErr.message}`);

    // 2. 提醒未读计数 + 前5条
    let reminderQuery = client
      .from('reminders')
      .select('*', { count: 'exact' })
      .eq('is_read', false);
    if (!isAdmin) reminderQuery = reminderQuery.eq('user_id', userId);
    reminderQuery = reminderQuery.order('created_at', { ascending: false }).limit(5);
    const { data: reminders, count: reminderCount, error: remErr } = await reminderQuery;
    if (remErr) throw new Error(`reminders: ${remErr.message}`);

    // 3. 进行中货件（最近5条）— 独立查询避免 PostgREST schema cache 问题
    const { data: activeShipments, error: shipErr } = await client
      .from('fba_shipments')
      .select('id, shipment_no, status, total_boxes, created_at, shop_id')
      .in('status', ['draft', 'boxed', 'generated'])
      .order('created_at', { ascending: false })
      .limit(5);
    if (shipErr) throw new Error(`shipments: ${shipErr.message}`);

    // 独立查询店铺名称
    const shipStoreIds = (activeShipments || []).map((s) => (s as Record<string, unknown>).shop_id as string).filter(Boolean);
    const shipStoreMap = new Map<string, string>();
    if (shipStoreIds.length > 0) {
      const { data: shipStores } = await client
        .from('stores')
        .select('id, name')
        .in('id', shipStoreIds);
      for (const st of shipStores || []) {
        shipStoreMap.set(st.id, st.name);
      }
    }

    // 4. 数据速览
    const { count: activeStores, error: storeErr } = await client
      .from('stores')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active');
    if (storeErr) throw new Error(`stores: ${storeErr.message}`);

    const { count: activeProducts, error: prodErr } = await client
      .from('products')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active');
    if (prodErr) throw new Error(`products: ${prodErr.message}`);

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { count: weekShipments, error: weekErr } = await client
      .from('fba_shipments')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', weekAgo);
    if (weekErr) throw new Error(`week_shipments: ${weekErr.message}`);

    const { count: pendingMappings, error: mapErr } = await client
      .from('fba_shipment_items')
      .select('*', { count: 'exact', head: true })
      .eq('mapping_status', 'pending');
    if (mapErr) throw new Error(`pending_mappings: ${mapErr.message}`);

    return ok({
      todo_count: todoCount || 0,
      reminder_unread_count: reminderCount || 0,
      todos: todos || [],
      reminders: reminders || [],
      active_shipments: (activeShipments || []).map((s) => {
        const sp = s as Record<string, unknown>;
        return {
          id: sp.id,
          shipment_no: sp.shipment_no,
          status: sp.status,
          total_boxes: sp.total_boxes,
          created_at: sp.created_at,
          shop: sp.shop_id ? { name: shipStoreMap.get(sp.shop_id as string) || '' } : null,
        };
      }),
      quick_stats: {
        active_stores: activeStores || 0,
        active_products: activeProducts || 0,
        week_shipments: weekShipments || 0,
        pending_mapping_skus: pendingMappings || 0,
      },
    });
  } catch (e) {
    const msg = (e as { message?: string })?.message || '获取工作台汇总失败';
    return fail(msg);
  }
}
