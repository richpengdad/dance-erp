import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { kgToLb, cmToIn, calcVolumeCm3, calcVolumeIn3 } from '@/lib/fba-utils';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';
import { completeTodosBySource } from '@/lib/todo-service';

// GET /api/fba-shipments/[id] — detail with items and boxes
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // 拆分查询：避免 PostgREST schema cache 嵌套查询失败
    const { data: shipment, error } = await client
      .from('fba_shipments')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!shipment) return fail('发货计划不存在', 404);

    // 独立查询店铺信息（避免嵌套 select 失败）
    if (shipment.shop_id) {
      const { data: storeInfo } = await client
        .from('stores')
        .select('id, name, store_code')
        .eq('id', shipment.shop_id)
        .maybeSingle();
      shipment.shop = storeInfo;
    }

    // Permission check: require login + store access for non-admin
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: userStore } = await client
        .from('user_stores')
        .select('store_id')
        .eq('user_id', userId)
        .eq('store_id', shipment.shop_id)
        .maybeSingle();
      if (!userStore) return fail('无权查看此发货计划', 403);
    }

    // 获取 items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('*')
      .eq('shipment_id', id)
      .order('sort_order', { ascending: true });

    // 获取包装盒信息：通过 product_id → store_products(package_box_id) → package_boxes(name)
    const mappedProductIds = (items || [])
      .filter((it: Record<string, unknown>) => it.product_id && it.mapping_status === 'mapped')
      .map((it: Record<string, unknown>) => it.product_id as string);
    
    let packageBoxMap: Record<string, string> = {};
    if (mappedProductIds.length > 0) {
      const { data: sps } = await client
        .from('store_products')
        .select('id, product_id, package_box_id')
        .eq('store_id', shipment.shop_id)
        .in('product_id', mappedProductIds);
      
      const boxIds = (sps || [])
        .map((sp: Record<string, unknown>) => sp.package_box_id as string | null)
        .filter((bid: string | null): bid is string => !!bid);
      
      let boxNameMap: Record<string, string> = {};
      if (boxIds.length > 0) {
        const { data: boxes2 } = await client
          .from('package_boxes')
          .select('id, name')
          .in('id', boxIds);
        (boxes2 || []).forEach((b: Record<string, string>) => {
          boxNameMap[b.id] = b.name;
        });
      }
      // Map product_id → package_box_name
      (sps || []).forEach((sp: Record<string, unknown>) => {
        const bid = sp.package_box_id as string | null;
        if (bid && boxNameMap[bid]) {
          packageBoxMap[sp.product_id as string] = boxNameMap[bid];
        }
      });
    }

    // Attach package_box_name to items + 确保 sort_order 正序
    const itemsWithBox = (items || [])
      .slice()
      .sort((a, b) => {
        const sa = (a as { sort_order?: number }).sort_order ?? 0;
        const sb = (b as { sort_order?: number }).sort_order ?? 0;
        return sa - sb;
      })
      .map((it: Record<string, unknown>) => ({
        ...it,
        package_box_name: (it.product_id && packageBoxMap[it.product_id as string]) || null,
      }));

    // 获取 boxes
    const { data: boxes } = await client
      .from('fba_shipment_boxes')
      .select('*')
      .eq('shipment_id', id)
      .order('box_no', { ascending: true });

    return ok({
      ...shipment,
      items: itemsWithBox,
      boxes: boxes || [],
    });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// PUT /api/fba-shipments/[id] — update (e.g. status, plan_name)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: shipment } = await client
        .from('fba_shipments')
        .select('shop_id')
        .eq('id', id)
        .maybeSingle();
      if (shipment) {
        const { data: userStore } = await client
          .from('user_stores')
          .select('store_id')
          .eq('user_id', userId)
          .eq('store_id', shipment.shop_id)
          .maybeSingle();
        if (!userStore) return fail('无权编辑此发货计划', 403);
      }
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.status) updateData.status = body.status;
    if (body.plan_name) updateData.plan_name = body.plan_name;

    // 状态时间戳自动设置
    if (body.status === 'picked_up' && !body.picked_up_at) updateData.picked_up_at = new Date().toISOString();
    if (body.status === 'arrived' && body.arrived_at) updateData.arrived_at = body.arrived_at;
    if (body.status === 'warehoused') updateData.warehoused_at = new Date().toISOString();

    // 货代成本字段
    const logisticsFields = [
      'ship_date', 'ship_method', 'freight_pieces', 'chargeable_weight',
      'freight_cost_name', 'freight_amount', 'freight_currency',
      'freight_unit_price', 'freight_zipcode', 'warehouse_code', 'freight_remark',
    ];
    for (const f of logisticsFields) {
      if (body[f] !== undefined) updateData[f] = body[f];
    }

    const { data, error } = await client
      .from('fba_shipments')
      .update(updateData)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return ok(data);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// DELETE /api/fba-shipments/[id] — delete (cascade items and boxes)
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    // Check status — only draft can be deleted
    const { data: existing, error: checkErr } = await client
      .from('fba_shipments')
      .select('status, shop_id')
      .eq('id', id)
      .maybeSingle();
    if (checkErr) throw new Error(checkErr.message);
    if (!existing) return fail('发货计划不存在', 404);
    if (existing.status !== 'draft') return fail('只能删除草稿状态的发货计划', 400);

    if (!isAdminUser(userId)) {
      const { data: userStore } = await client
        .from('user_stores')
        .select('store_id')
        .eq('user_id', userId)
        .eq('store_id', existing.shop_id)
        .maybeSingle();
      if (!userStore) return fail('无权删除此发货计划', 403);
    }

    // B13: Complete associated todos before deleting
    await completeTodosBySource('fba_shipment', id, userId);

    await client.from('fba_shipment_boxes').delete().eq('shipment_id', id);
    await client.from('fba_shipment_items').delete().eq('shipment_id', id);
    const { error } = await client.from('fba_shipments').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
