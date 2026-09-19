import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// PUT /api/fba-shipments/[id]/items — batch update item quantities
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    if (!Array.isArray(body.items)) {
      return fail('items 必须是数组', 400);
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
