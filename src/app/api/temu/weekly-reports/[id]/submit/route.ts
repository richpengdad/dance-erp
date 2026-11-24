import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// POST /api/temu/weekly-reports/[id]/submit — 提交（服务端全量校验，锁定）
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
  if (r.status === 'submitted') return fail('周报已提交', 400);

  // 1. 必填校验（金额类允许 0，不可 null）
  const amountFields = [
    'settlement_amount', 'purchase_cost', 'freight_cost', 'packaging_cost',
    'penalty_stockout', 'penalty_delay', 'penalty_quality', 'penalty_ip',
    'received_amount', 'inventory_amount', 'slow_moving_amount',
  ];
  for (const f of amountFields) {
    if (r[f] === null || r[f] === undefined) return fail(`字段 ${f} 不能为空`, 400);
  }

  // 2. 金额不能为负
  for (const f of [...amountFields, 'received_amount']) {
    if (Number(r[f]) < 0) return fail(`字段 ${f} 不能为负`, 400);
  }

  // 3. 波动校验：与上一周已提交数据比较
  const prevWeekStart = new Date(r.week_start);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);
  const prevWeekStr = prevWeekStart.toISOString().split('T')[0];

  const { data: prevReport } = await client
    .from('temu_weekly_reports')
    .select('*')
    .eq('store_id', r.store_id)
    .eq('week_start', prevWeekStr)
    .eq('status', 'submitted')
    .limit(1);

  if (prevReport && prevReport.length > 0) {
    const prev = prevReport[0];
    const fluctFields = ['settlement_amount', 'purchase_cost', 'received_amount'];
    let hasFluct = false;
    for (const f of fluctFields) {
      const prevVal = Number(prev[f]);
      const currVal = Number(r[f]);
      if (prevVal > 0) {
        const change = Math.abs((currVal - prevVal) / prevVal);
        if (change > 0.5) {
          hasFluct = true;
          break;
        }
      }
    }
    if (hasFluct && !r.fluct_notes) {
      return fail('存在环比波动超过50%的字段，请填写波动说明', 400);
    }
  }

  // 锁定
  const { data, error } = await client
    .from('temu_weekly_reports')
    .update({
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select();

  if (error) return fail(`提交失败: ${error.message}`, 500);
  return ok(data[0]);
}
