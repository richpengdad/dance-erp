import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// GET /api/temu/dashboard — 经营看板数据
export async function GET(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  const weekStart = searchParams.get('week_start');

  const client = getSupabaseClient();

  // 获取 Temu 平台店铺
  const { data: temuPlatform } = await client
    .from('platforms')
    .select('id')
    .eq('code', 'temu')
    .limit(1);

  if (!temuPlatform || temuPlatform.length === 0) return ok({ stores: [], dashboards: [] });

  const { data: temuStores } = await client
    .from('stores')
    .select('id, name')
    .eq('platform_id', temuPlatform[0].id);

  let storeIds = (temuStores || []).map(s => s.id);
  if (!isAdminUser(userId)) {
    const userStoreIds = await getUserStoreIds(request);
    if (userStoreIds !== null) storeIds = storeIds.filter(id => userStoreIds.includes(id));
  }
  if (storeId) storeIds = storeIds.filter(id => id === storeId);

  const dashboards = [];

  for (const sid of storeIds) {
    const store = temuStores?.find(s => s.id === sid);

    // 获取本周报
    let reportQuery = client
      .from('temu_weekly_reports')
      .select('*')
      .eq('store_id', sid)
      .eq('status', 'submitted')
      .order('week_start', { ascending: false })
      .limit(1);

    const { data: reports } = await reportQuery;
    const report = reports?.[0] || null;

    if (!report) {
      dashboards.push({
        store_id: sid,
        store_name: store?.name || '',
        week_start: weekStart || '',
        metrics: null,
        prev_metrics: null,
      });
      continue;
    }

    // 计算指标
    const settlement = Number(report.settlement_amount) || 0;
    const purchaseCost = Number(report.purchase_cost) || 0;
    const freightCost = Number(report.freight_cost) || 0;
    const packagingCost = Number(report.packaging_cost) || 0;
    const penaltyTotal =
      (Number(report.penalty_stockout) || 0) +
      (Number(report.penalty_delay) || 0) +
      (Number(report.penalty_quality) || 0) +
      (Number(report.penalty_ip) || 0);

    const grossProfit = settlement - purchaseCost - freightCost - packagingCost;
    const grossMarginRate = settlement > 0 ? grossProfit / settlement : 0;
    const penaltyRatio = grossProfit > 0 ? penaltyTotal / grossProfit : 0;
    const onSaleCount = report.on_sale_sku_count || 0;
    const stockoutRate = onSaleCount > 0 ? (report.out_of_stock_sku_count || 0) / onSaleCount : 0;
    const sellThroughRate = onSaleCount > 0 ? (report.active_sku_count || 0) / onSaleCount : 0;
    const inventoryAmount = Number(report.inventory_amount) || 0;
    const slowMovingAmount = Number(report.slow_moving_amount) || 0;
    const slowMovingRatio = inventoryAmount > 0 ? slowMovingAmount / inventoryAmount : 0;

    // 库存周转天数 = 平均库存金额 / 本期销售成本 * 本期天数(7)
    const turnoverDays = purchaseCost > 0 ? (inventoryAmount / purchaseCost) * 7 : 0;

    const newSubmitted = report.new_submitted_count || 0;
    const approved = report.approved_count || 0;
    const newApprovalRate = newSubmitted > 0 ? approved / newSubmitted : 0;

    // 获取上周数据用于环比
    const prevWeekDate = new Date(report.week_start);
    prevWeekDate.setDate(prevWeekDate.getDate() - 7);
    const prevWeekStr = prevWeekDate.toISOString().split('T')[0];

    const { data: prevReports } = await client
      .from('temu_weekly_reports')
      .select('*')
      .eq('store_id', sid)
      .eq('week_start', prevWeekStr)
      .eq('status', 'submitted')
      .limit(1);

    let prevMetrics = null;
    if (prevReports && prevReports.length > 0) {
      const prev = prevReports[0];
      const prevSettlement = Number(prev.settlement_amount) || 0;
      const prevGrossProfit = prevSettlement - (Number(prev.purchase_cost) || 0) - (Number(prev.freight_cost) || 0) - (Number(prev.packaging_cost) || 0);
      const prevPenalty = (Number(prev.penalty_stockout) || 0) + (Number(prev.penalty_delay) || 0) + (Number(prev.penalty_quality) || 0) + (Number(prev.penalty_ip) || 0);
      prevMetrics = {
        gross_profit: prevGrossProfit,
        gross_margin_rate: prevSettlement > 0 ? prevGrossProfit / prevSettlement : 0,
        penalty_total: prevPenalty,
        penalty_ratio: prevGrossProfit > 0 ? prevPenalty / prevGrossProfit : 0,
        stockout_rate: (prev.on_sale_sku_count || 0) > 0 ? (prev.out_of_stock_sku_count || 0) / prev.on_sale_sku_count : 0,
        sell_through_rate: (prev.on_sale_sku_count || 0) > 0 ? (prev.active_sku_count || 0) / prev.on_sale_sku_count : 0,
        inventory_turnover_days: (Number(prev.purchase_cost) || 0) > 0 ? ((Number(prev.inventory_amount) || 0) / Number(prev.purchase_cost)) * 7 : 0,
        slow_moving_ratio: (Number(prev.inventory_amount) || 0) > 0 ? (Number(prev.slow_moving_amount) || 0) / Number(prev.inventory_amount) : 0,
        new_approval_rate: (prev.new_submitted_count || 0) > 0 ? (prev.approved_count || 0) / prev.new_submitted_count : 0,
        target_achievement_rate: null,
      };
    }

    dashboards.push({
      store_id: sid,
      store_name: store?.name || '',
      week_start: report.week_start,
      metrics: {
        gross_profit: grossProfit,
        gross_margin_rate: grossMarginRate,
        penalty_total: penaltyTotal,
        penalty_ratio: penaltyRatio,
        stockout_rate: stockoutRate,
        sell_through_rate: sellThroughRate,
        inventory_turnover_days: turnoverDays,
        slow_moving_ratio: slowMovingRatio,
        new_approval_rate: newApprovalRate,
        target_achievement_rate: null, // 目标在配置中心按店按月维护
      },
      prev_metrics: prevMetrics,
    });
  }

  return ok({ stores: temuStores?.filter(s => storeIds.includes(s.id)) || [], dashboards });
}
