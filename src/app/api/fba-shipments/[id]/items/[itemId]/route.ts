import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// PUT /api/fba-shipments/[id]/items/[itemId] — update single item (e.g. remap merchant_sku)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, itemId } = await params;
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

    // Remap: change merchant_sku and find matching product variant
    if (body.variant_id !== undefined) {
      updateData.variant_id = body.variant_id;

      if (body.variant_id) {
        const { data: variant } = await client
          .from('product_variants')
          .select('id, sku, product_id, color, size, status')
          .eq('id', body.variant_id)
          .maybeSingle();

        if (variant) {
          updateData.product_id = variant.product_id;
          updateData.original_sku = variant.sku;
          updateData.mapping_status = 'mapped';
          if (body.merchant_sku) {
            updateData.merchant_sku = body.merchant_sku;
          }
        }
      } else {
        updateData.product_id = null;
        updateData.original_sku = null;
        updateData.mapping_status = 'pending';
      }
    }

    if (body.merchant_sku !== undefined && body.variant_id === undefined) {
      updateData.merchant_sku = body.merchant_sku;
    }

    if (body.actual_qty !== undefined) {
      // Validate: can't be less than packed
      const { data: boxes } = await client
        .from('fba_shipment_boxes')
        .select('items')
        .eq('shipment_id', id);

      let packedQty = 0;
      for (const box of (boxes || [])) {
        if (box.items && Array.isArray(box.items)) {
          for (const bi of box.items) {
            if (bi.item_id === itemId) packedQty += bi.quantity;
          }
        }
      }
      if (body.actual_qty < packedQty) {
        return fail(`发货数量不能小于已装箱数量（${packedQty}）`, 400);
      }
      updateData.actual_qty = body.actual_qty;
    }

    if (body.product_name !== undefined) updateData.product_name = body.product_name;
    if (body.units_per_box !== undefined) updateData.units_per_box = body.units_per_box;

    const { data, error } = await client
      .from('fba_shipment_items')
      .update(updateData)
      .eq('id', itemId)
      .eq('shipment_id', id)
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

    return ok(data, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// DELETE /api/fba-shipments/[id]/items/[itemId] — delete single item
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, itemId } = await params;

    const { error } = await client
      .from('fba_shipment_items')
      .delete()
      .eq('id', itemId)
      .eq('shipment_id', id);

    if (error) throw new Error(error.message);

    // Recalculate shipment total_items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('actual_qty')
      .eq('shipment_id', id);

    const totalItems = (items || []).reduce((sum: number, it: { actual_qty: number }) => sum + it.actual_qty, 0);
    await client.from('fba_shipments').update({ total_items: totalItems }).eq('id', id);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
