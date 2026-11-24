import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// GET /api/temu/weekly-reports/[id] — 详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { id } = await params;
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('temu_weekly_reports')
    .select('*')
    .eq('id', id)
    .limit(1);

  if (error) return fail(`查询失败: ${error.message}`, 500);
  if (!data || data.length === 0) return fail('周报不存在', 404);

  return ok(data[0]);
}

// PUT /api/temu/weekly-reports/[id] — 修改（仅 draft 可改）
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { id } = await params;
  const body = await request.json();
  const client = getSupabaseClient();

  // 检查状态
  const { data: existing } = await client
    .from('temu_weekly_reports')
    .select('id, status')
    .eq('id', id)
    .limit(1);

  if (!existing || existing.length === 0) return fail('周报不存在', 404);
  if (existing[0].status === 'submitted') return fail('已提交的周报不可修改', 400);

  const { data, error } = await client
    .from('temu_weekly_reports')
    .update({
      settlement_amount: body.settlement_amount ?? 0,
      purchase_cost: body.purchase_cost ?? 0,
      freight_cost: body.freight_cost ?? 0,
      packaging_cost: body.packaging_cost ?? 0,
      penalty_stockout: body.penalty_stockout ?? 0,
      penalty_delay: body.penalty_delay ?? 0,
      penalty_quality: body.penalty_quality ?? 0,
      penalty_ip: body.penalty_ip ?? 0,
      received_amount: body.received_amount ?? 0,
      on_sale_sku_count: body.on_sale_sku_count ?? 0,
      out_of_stock_sku_count: body.out_of_stock_sku_count ?? 0,
      active_sku_count: body.active_sku_count ?? 0,
      inventory_amount: body.inventory_amount ?? 0,
      slow_moving_amount: body.slow_moving_amount ?? 0,
      new_submitted_count: body.new_submitted_count ?? 0,
      approved_count: body.approved_count ?? 0,
      fluct_notes: body.fluct_notes || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select();

  if (error) return fail(`更新失败: ${error.message}`, 500);
  return ok(data[0]);
}
