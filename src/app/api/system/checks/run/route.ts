import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';
import { createReminder } from '@/lib/todo-service';

export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const isAdmin = userId === 'u-admin';
    if (!isAdmin) return fail('仅管理员可执行巡检', 403);

    const client = getSupabaseClient();
    let remindersCreated = 0;

    // 1. 汇率新鲜度检查
    const { data: latestRate, error: rateErr } = await client
      .from('exchange_rates')
      .select('effective_date')
      .order('effective_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (rateErr) throw rateErr;

    if (latestRate?.effective_date) {
      const effDate = new Date(latestRate.effective_date as string);
      const daysSince = Math.floor((Date.now() - effDate.getTime()) / (1000 * 60 * 60 * 24));
      if (daysSince > 7) {
        await createReminder({
          userId: 'u-admin',
          type: 'rate_stale',
          title: `汇率已 ${daysSince} 天未更新，请及时维护`,
          content: `最新汇率日期为 ${latestRate.effective_date}，已超过 7 天未更新。`,
          linkUrl: '/system/exchange-rates',
          sourceType: 'system_check',
          sourceId: 'rate_stale',
        });
        remindersCreated++;
      }
    }

    // 2. 同步失败存量检查
    const { data: syncFailed, error: syncErr } = await client
      .from('store_products')
      .select('store_id, sync_error')
      .not('sync_error', 'is', null)
      .neq('sync_error', '');
    if (syncErr) throw syncErr;

    if (syncFailed && syncFailed.length > 0) {
      const failedStores = new Set(syncFailed.map((s) => (s as Record<string, unknown>).store_id as string));
      await createReminder({
        userId: 'u-admin',
        type: 'sync_failed_stale',
        title: `有 ${failedStores.size} 个店铺存在同步失败的产品`,
        content: `共 ${syncFailed.length} 条产品同步失败，请检查并处理。`,
        linkUrl: '/products/store-products',
        sourceType: 'system_check',
        sourceId: 'sync_failed_stale',
      });
      remindersCreated++;
    }

    return ok({ checked: 2, reminders_created: remindersCreated }, '巡检完成');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '巡检失败';
    return fail(msg);
  }
}
