import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// Apply simulated prices to store_products in batch
export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const simulationIds: string[] = body.simulation_ids || [];
    if (!simulationIds.length) return fail('模拟记录ID不能为空');

    // Get simulations
    const { data: sims, error: simError } = await client.from('price_simulations').select('*').in('id', simulationIds);
    if (simError) throw new Error(simError.message);
    if (!sims?.length) return fail('模拟记录不存在');

    let applied = 0;
    for (const sim of sims) {
      if (!sim.store_id) continue;

      // Update store_product price
      const { error: updateError } = await client.from('store_products')
        .update({
          price: sim.calculated_price,
          currency: sim.target_currency,
          updated_at: new Date().toISOString(),
        })
        .eq('store_id', sim.store_id)
        .eq('product_id', sim.product_id);

      if (updateError) throw new Error(updateError.message);

      // Mark simulation as applied
      const { error: markError } = await client.from('price_simulations')
        .update({ is_applied: true })
        .eq('id', sim.id);

      if (markError) throw new Error(markError.message);
      applied++;
    }

    // 定价应用完成提醒
    if (applied > 0) {
      try {
        const { createReminder } = await import('@/lib/todo-service');
        await createReminder({
          userId: 'u-admin',
          type: 'success',
          title: `定价规则批量应用完成`,
          content: `已成功将 ${applied} 条模拟定价应用到店铺产品。请前往店铺产品列表核对价格。`,
          sourceType: 'pricing_apply',
          sourceId: `pricing-apply-${Date.now()}`,
        });
      } catch { /* reminder failure should not block pricing */ }
    }

    return ok({ applied }, `成功应用 ${applied} 条定价到店铺产品`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
