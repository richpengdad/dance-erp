import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { kgToLb, cmToIn, calcVolumeCm3, calcVolumeIn3 } from '@/lib/fba-utils';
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

// PUT /api/fba-shipments/[id]/boxes/[boxId] — update box
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; boxId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, boxId } = await params;
    const body = await request.json();

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权编辑此装箱数据', 403);
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.box_no) updateData.box_no = body.box_no;
    if (body.items !== undefined) updateData.items = body.items;

    if (body.weight_kg !== undefined) {
      const weightKg = parseFloat(body.weight_kg);
      updateData.weight_kg = weightKg;
      updateData.weight_lb = kgToLb(weightKg);
    }
    if (body.length_cm !== undefined || body.width_cm !== undefined || body.height_cm !== undefined) {
      const lengthCm = parseFloat(body.length_cm);
      const widthCm = parseFloat(body.width_cm);
      const heightCm = parseFloat(body.height_cm);
      updateData.length_cm = lengthCm;
      updateData.width_cm = widthCm;
      updateData.height_cm = heightCm;
      const lengthIn = cmToIn(lengthCm);
      const widthIn = cmToIn(widthCm);
      const heightIn = cmToIn(heightCm);
      updateData.length_in = lengthIn;
      updateData.width_in = widthIn;
      updateData.height_in = heightIn;
      updateData.volume_cm3 = calcVolumeCm3(lengthCm, widthCm, heightCm);
      updateData.volume_in3 = calcVolumeIn3(lengthIn, widthIn, heightIn);
    }

    const { data, error } = await client
      .from('fba_shipment_boxes')
      .update(updateData)
      .eq('id', boxId)
      .eq('shipment_id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    // 重新计算汇总
    await recalcTotals(client, id);

    return ok(data, '装箱数据已更新');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// DELETE /api/fba-shipments/[id]/boxes/[boxId] — delete box
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; boxId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, boxId } = await params;

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权删除此装箱数据', 403);
    }

    const { error } = await client
      .from('fba_shipment_boxes')
      .delete()
      .eq('id', boxId)
      .eq('shipment_id', id);

    if (error) throw new Error(error.message);

    await recalcTotals(client, id);

    return ok(null, '装箱数据已删除');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

async function recalcTotals(client: ReturnType<typeof getSupabaseClient>, shipmentId: string) {
  const { data: boxes } = await client
    .from('fba_shipment_boxes')
    .select('weight_kg, weight_lb, volume_cm3, volume_in3')
    .eq('shipment_id', shipmentId);

  const boxList = boxes || [];
  const totalBoxes = boxList.length;
  const totalWeightKg = boxList.reduce((sum: number, b: Record<string, string>) => sum + parseFloat(String(b.weight_kg)), 0);
  const totalWeightLb = boxList.reduce((sum: number, b: Record<string, string>) => sum + parseFloat(String(b.weight_lb)), 0);
  const totalVolumeCm3 = boxList.reduce((sum: number, b: Record<string, string>) => sum + parseFloat(String(b.volume_cm3)), 0);
  const totalVolumeIn3 = boxList.reduce((sum: number, b: Record<string, string>) => sum + parseFloat(String(b.volume_in3)), 0);

  await client
    .from('fba_shipments')
    .update({
      total_boxes: totalBoxes,
      total_weight_kg: Math.round(totalWeightKg * 100) / 100,
      total_weight_lb: Math.round(totalWeightLb * 100) / 100,
      total_volume_cm3: Math.round(totalVolumeCm3 * 100) / 100,
      total_volume_in3: Math.round(totalVolumeIn3 * 100) / 100,
      status: totalBoxes > 0 ? 'boxed' : 'draft',
      updated_at: new Date().toISOString(),
    })
    .eq('id', shipmentId);
}
