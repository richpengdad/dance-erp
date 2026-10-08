import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';

// Helper: check if user has access to a shipment's store
async function checkShipmentAccess(request: NextRequest, client: ReturnType<typeof getSupabaseClient>, shipmentId: string): Promise<boolean> {
  const userId = getCurrentUserId(request);
  if (!userId) return false;
  if (isAdminUser(userId)) return true;
  const { data: shipment } = await client
    .from('fba_shipments')
    .select('shop_id')
    .eq('id', shipmentId)
    .maybeSingle();
  if (!shipment) return false;
  const { data: userStore } = await client
    .from('user_stores')
    .select('store_id')
    .eq('user_id', userId)
    .eq('store_id', shipment.shop_id)
    .maybeSingle();
  return !!userStore;
}

// GET /api/fba-shipments/[id]/items — list items (optional filter by mapping_status)
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const mappingStatus = searchParams.get('mapping_status');

    let query = client
      .from('fba_shipment_items')
      .select('*')
      .eq('shipment_id', id)
      .order('sort_order', { ascending: true });

    if (mappingStatus) {
      query = query.eq('mapping_status', mappingStatus);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    // 确保 items 按 sort_order 正序排列（与上传 Excel 的行序一致）
    const sortedData = (data || []).slice().sort((a, b) => {
      const sa = (a as { sort_order?: number }).sort_order ?? 0;
      const sb = (b as { sort_order?: number }).sort_order ?? 0;
      return sa - sb;
    });
    return ok(sortedData);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// PUT /api/fba-shipments/[id]/items — batch update item quantities
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    if (!Array.isArray(body.items)) {
      return fail('items 必须是数组', 400);
    }

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权编辑此发货计划的商品', 403);
    }

    // Validate: new qty can't be less than packed qty (sum of box items)
    for (const item of body.items as { id: string; actual_qty: number }[]) {
      if (item.actual_qty < 0) {
        return fail('发货数量不能为负数', 400);
      }
      // Get all boxes for this shipment
      const { data: boxes } = await client
        .from('fba_shipment_boxes')
        .select('items')
        .eq('shipment_id', id);

      let packedQty = 0;
      for (const box of (boxes || [])) {
        if (box.items && Array.isArray(box.items)) {
          for (const bi of box.items) {
            if (bi.item_id === item.id) {
              packedQty += bi.quantity;
            }
          }
        }
      }
      if (item.actual_qty < packedQty) {
        return fail(`发货数量不能小于已装箱数量（${packedQty}）`, 400);
      }
    }

    let updated = 0;
    for (const item of body.items as { id: string; actual_qty: number }[]) {
      const { error } = await client
        .from('fba_shipment_items')
        .update({ actual_qty: item.actual_qty, updated_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('shipment_id', id);

      if (error) throw new Error(error.message);
      updated++;
    }

    // Recalculate shipment total_items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('actual_qty')
      .eq('shipment_id', id);

    const totalItems = (items || []).reduce((sum: number, it: { actual_qty: number }) => sum + it.actual_qty, 0);
    await client.from('fba_shipments').update({ total_items: totalItems }).eq('id', id);

    return ok({ updated }, '发货数量已更新');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// POST /api/fba-shipments/[id]/items — add a single item manually
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权添加此发货计划的商品', 403);
    }

    // Get max sort_order
    const { data: maxItem } = await client
      .from('fba_shipment_items')
      .select('sort_order')
      .eq('shipment_id', id)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextSort = (maxItem?.sort_order || 0) + 1;

    // If variant_id is provided, look up product variant info
    let product_id = body.product_id || null;
    let variant_id = body.variant_id || null;
    let original_sku = null;
    let mapping_status = 'pending';

    if (variant_id) {
      const { data: variant } = await client
        .from('product_variants')
        .select('id, sku, product_id, color, size, status')
        .eq('id', variant_id)
        .maybeSingle();

      if (variant) {
        product_id = variant.product_id;
        original_sku = variant.sku;
        mapping_status = 'mapped';
      }
    }

    const newItem = {
      id: crypto.randomUUID(),
      shipment_id: id,
      merchant_sku: body.merchant_sku || '',
      product_name: body.product_name || null,
      actual_qty: body.actual_qty || 0,
      units_per_box: body.units_per_box || 0,
      product_id,
      variant_id,
      original_sku,
      mapping_status,
      sort_order: nextSort,
    };

    const { data, error } = await client
      .from('fba_shipment_items')
      .insert(newItem)
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    // Recalculate shipment total_items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('actual_qty')
      .eq('shipment_id', id);

    const totalItems = (items || []).reduce((sum: number, it: { actual_qty: number }) => sum + it.actual_qty, 0);
    await client.from('fba_shipments').update({ total_items: totalItems }).eq('id', id);

    return ok(data, '商品已添加');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
