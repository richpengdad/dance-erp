import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// POST /api/temu/weekly-reports/[id]/copy-last — 复制上周数据
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { id } = await params;
  const client = getSupabaseClient();

  // 获取当前周报
  const { data: report } = await client
    .from('temu_weekly_reports')
    .select('*')
    .eq('id', id)
    .limit(1);

  if (!report || report.length === 0) return fail('周报不存在', 404);
  const r = report[0];
  if (r.status === 'submitted') return fail('已提交的周报不可修改', 400);

  // 计算上一周
  const prevWeekStart = new Date(r.week_start);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);
  const prevWeekStr = prevWeekStart.toISOString().split('T')[0];

  // 获取上一周已提交数据
  const { data: prevReport } = await client
    .from('temu_weekly_reports')
    .select('*')
    .eq('store_id', r.store_id)
    .eq('week_start', prevWeekStr)
    .eq('status', 'submitted')
    .limit(1);

  if (!prevReport || prevReport.length === 0) {
    return fail('上一周无已提交的周报数据', 400);
  }

  const prev = prevReport[0];
  const copyFields = [
    'settlement_amount', 'purchase_cost', 'freight_cost', 'packaging_cost',
    'penalty_stockout', 'penalty_delay', 'penalty_quality', 'penalty_ip',
    'received_amount', 'on_sale_sku_count', 'out_of_stock_sku_count',
    'active_sku_count', 'inventory_amount', 'slow_moving_amount',
    'new_submitted_count', 'approved_count',
  ];

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const f of copyFields) {
    updateData[f] = prev[f];
  }

  const { data, error } = await client
    .from('temu_weekly_reports')
    .update(updateData)
    .eq('id', id)
    .select();

  if (error) return fail(`复制失败: ${error.message}`, 500);
  return ok(data[0]);
}
