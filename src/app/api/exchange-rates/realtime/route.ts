import { NextResponse } from 'next/server';
import { ok, fail } from '@/lib/api';

interface RealtimeRate {
  pair: string;
  from: string;
  to: string;
  rate: number;
  prev: number;
  trend: 'up' | 'down' | 'flat';
}

export async function GET() {
  try {
    // frankfurter.app is a free, open-source FX API (ECB rates, no API key)
    // Fetch latest and historical (previous day) for trend comparison
    const todayRes = await fetch('https://api.frankfurter.app/latest?from=USD&to=CNY,EUR', {
      signal: AbortSignal.timeout(8000), redirect: 'follow',
    });
    if (!todayRes.ok) {
      return fail('无法获取实时汇率');
    }
    const todayData = await todayRes.json() as { rates: Record<string, number>; date: string };

    // Fetch previous day for trend
    const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const prevRes = await fetch(
      `https://api.frankfurter.app/${yesterdayStr}?from=USD&to=CNY,EUR`,
      { signal: AbortSignal.timeout(8000), redirect: 'follow' },
    );
    const prevData = prevRes.ok
      ? (await prevRes.json()) as { rates: Record<string, number> }
      : null;

    // Fetch EUR/CNY directly
    const eurRes = await fetch('https://api.frankfurter.app/latest?from=EUR&to=CNY', {
      signal: AbortSignal.timeout(8000), redirect: 'follow',
    });
    const eurData = eurRes.ok
      ? (await eurRes.json()) as { rates: Record<string, number> }
      : null;

    // Fetch EUR/CNY previous
    const eurPrevRes = await fetch(
      `https://api.frankfurter.app/${yesterdayStr}?from=EUR&to=CNY`,
      { signal: AbortSignal.timeout(8000), redirect: 'follow' },
    );
    const eurPrevData = eurPrevRes.ok
      ? (await eurPrevRes.json()) as { rates: Record<string, number> }
      : null;

    const result: RealtimeRate[] = [];

    // USD/CNY
    const usdCny = todayData.rates?.['CNY'];
    const usdCnyPrev = prevData?.rates?.['CNY'];
    if (usdCny) {
      result.push({
        pair: 'USD/CNY',
        from: 'USD',
        to: 'CNY',
        rate: usdCny,
        prev: usdCnyPrev ?? usdCny,
        trend: usdCnyPrev
          ? usdCny > usdCnyPrev
            ? 'up'
            : usdCny < usdCnyPrev
              ? 'down'
              : 'flat'
          : 'flat',
      });
    }

    // EUR/CNY
    const eurCny = eurData?.rates?.['CNY'];
    const eurCnyPrev = eurPrevData?.rates?.['CNY'];
    if (eurCny) {
      result.push({
        pair: 'EUR/CNY',
        from: 'EUR',
        to: 'CNY',
        rate: eurCny,
        prev: eurCnyPrev ?? eurCny,
        trend: eurCnyPrev
          ? eurCny > eurCnyPrev
            ? 'up'
            : eurCny < eurCnyPrev
              ? 'down'
              : 'flat'
          : 'flat',
      });
    }

    return ok(result, '实时汇率获取成功');
  } catch (error) {
    console.error('[exchange-rates/realtime] error:', error);
    return fail('获取实时汇率失败，请稍后重试');
  }
}
