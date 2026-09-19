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

interface BoxItem {
  item_id: string;
  merchant_sku: string;
  original_sku: string | null;
  quantity: number;
}

// POST /api/fba-shipments/[id]/boxes — add box
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权操作此发货计划的装箱数据', 403);
    }

    const weightKg = parseFloat(body.weight_kg);
    const lengthCm = parseFloat(body.length_cm);
    const widthCm = parseFloat(body.width_cm);
    const heightCm = parseFloat(body.height_cm);

    if (isNaN(weightKg) || isNaN(lengthCm) || isNaN(widthCm) || isNaN(heightCm)) {
      return fail('重量和尺寸为必填项');
    }

    // 换算
    const weightLb = kgToLb(weightKg);
    const lengthIn = cmToIn(lengthCm);
    const widthIn = cmToIn(widthCm);
    const heightIn = cmToIn(heightCm);
    const volumeCm3 = calcVolumeCm3(lengthCm, widthCm, heightCm);
    const volumeIn3 = calcVolumeIn3(lengthIn, widthIn, heightIn);

    const boxItems: BoxItem[] = body.items || [];

    const { data, error } = await client
      .from('fba_shipment_boxes')
      .insert({
        shipment_id: id,
        box_no: body.box_no,
        weight_kg: weightKg,
        length_cm: lengthCm,
        width_cm: widthCm,
        height_cm: heightCm,
        weight_lb: weightLb,
        length_in: lengthIn,
        width_in: widthIn,
        height_in: heightIn,
        volume_cm3: volumeCm3,
        volume_in3: volumeIn3,
        items: boxItems,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    // 更新发货计划的箱数和重量
    await updateShipmentTotals(client, id);

    return ok(data, '装箱数据已保存');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// GET /api/fba-shipments/[id]/boxes — list boxes
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client
      .from('fba_shipment_boxes')
      .select('*')
      .eq('shipment_id', id)
      .order('box_no', { ascending: true });

    if (error) throw new Error(error.message);
    return ok(data || []);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// 更新发货计划的汇总数据
async function updateShipmentTotals(client: ReturnType<typeof getSupabaseClient>, shipmentId: string) {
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
