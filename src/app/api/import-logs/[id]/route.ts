import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const operatorId = getCurrentUserId(request);
    if (!operatorId) return fail('未登录', 401);

    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('import_logs')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return fail('记录不存在', 404);
    return ok(data);
  } catch (e) {
    return fail(e instanceof Error ? e.message : '获取导入记录失败');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const operatorId = getCurrentUserId(request);
    if (!operatorId) return fail('未登录', 401);

    const { id } = await params;
    const client = getSupabaseClient();

    const { error } = await client.from('import_logs').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return ok({ deleted: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : '删除导入记录失败');
  }
}
