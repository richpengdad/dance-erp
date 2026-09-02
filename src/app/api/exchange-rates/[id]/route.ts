import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { ExchangeRate } from '@/lib/types';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const updateData: Record<string, unknown> = {};
    if (body.from_currency !== undefined) updateData.from_currency = body.from_currency;
    if (body.to_currency !== undefined) updateData.to_currency = body.to_currency;
    if (body.rate !== undefined) updateData.rate = body.rate;
    if (body.effective_date !== undefined) updateData.effective_date = body.effective_date;
    if (body.source !== undefined) updateData.source = body.source;
    if (body.remark !== undefined) updateData.remark = body.remark;

    const { data, error } = await client.from('exchange_rates').update(updateData).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('汇率记录不存在', 404);

    return ok(data[0] as ExchangeRate, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { error } = await client.from('exchange_rates').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
