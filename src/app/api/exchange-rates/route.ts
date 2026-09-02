import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { ExchangeRate } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('exchange_rates').select('*', { count: 'exact' });

    if (params.fromCurrency) query = query.eq('from_currency', params.fromCurrency);
    if (params.toCurrency) query = query.eq('to_currency', params.toCurrency);

    query = query.order('effective_date', { ascending: false }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as ExchangeRate[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.from_currency || !body.to_currency || !body.rate) {
      return fail('源币种、目标币种和汇率为必填项');
    }

    const { data, error } = await client.from('exchange_rates').insert({
      from_currency: body.from_currency,
      to_currency: body.to_currency,
      rate: body.rate,
      effective_date: body.effective_date || new Date().toISOString(),
      source: body.source || 'manual',
      remark: body.remark || null,
    }).select();

    if (error) throw new Error(error.message);

    return ok(data[0] as ExchangeRate, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
