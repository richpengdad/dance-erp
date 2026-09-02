import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// Import exchange rates in batch
export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const rates: Array<{ from_currency: string; to_currency: string; rate: string | number; effective_date?: string }> = body.rates || [];

    if (!rates.length) return fail('导入数据不能为空');

    const records = rates.map((r) => ({
      from_currency: r.from_currency,
      to_currency: r.to_currency,
      rate: r.rate,
      effective_date: r.effective_date || new Date().toISOString(),
      source: 'import' as const,
    }));

    const { data, error } = await client.from('exchange_rates').insert(records).select();
    if (error) throw new Error(error.message);

    return ok({ imported: data?.length || 0 }, `成功导入 ${data?.length || 0} 条汇率`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
