import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

export async function GET() {
  try {
    const client = getSupabaseClient();

    // Query latest 2 records for CNY->USD and CNY->EUR
    const pairs = [
      { from: 'CNY', to: 'USD' },
      { from: 'CNY', to: 'EUR' },
    ];

    const results: Array<{
      pair: string;
      from_currency: string;
      to_currency: string;
      rate: number;
      prev_rate: number | null;
      trend: 'up' | 'down' | 'flat';
      effective_date: string;
    }> = [];

    for (const p of pairs) {
      const { data, error } = await client
        .from('exchange_rates')
        .select('rate, effective_date')
        .eq('from_currency', p.from)
        .eq('to_currency', p.to)
        .order('effective_date', { ascending: false })
        .limit(2);

      if (error) throw new Error(error.message);

      if (data && data.length > 0) {
        const latest = Number(data[0].rate);
        const prev = data.length > 1 ? Number(data[1].rate) : null;
        let trend: 'up' | 'down' | 'flat' = 'flat';
        if (prev !== null) {
          if (latest > prev) trend = 'up';
          else if (latest < prev) trend = 'down';
        }
        results.push({
          pair: `${p.from}/${p.to}`,
          from_currency: p.from,
          to_currency: p.to,
          rate: latest,
          prev_rate: prev,
          trend,
          effective_date: data[0].effective_date,
        });
      }
    }

    return ok(results);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
