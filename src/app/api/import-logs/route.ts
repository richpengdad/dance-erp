import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const operatorId = getCurrentUserId(request);
    if (!operatorId) return fail('未登录', 401);

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'store_products';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');
    const search = searchParams.get('search') || '';

    const client = getSupabaseClient();
    let query = client
      .from('import_logs')
      .select('*')
      .eq('type', type)
      .order('created_at', { ascending: false });

    if (search) {
      query = query.or(`file_name.ilike.%${search}%,store_name.ilike.%${search}%,operator_name.ilike.%${search}%`);
    }

    const offset = (page - 1) * pageSize;
    const { data, error } = await query.range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    const { count } = await client
      .from('import_logs')
      .select('*', { count: 'exact', head: true })
      .eq('type', type);

    return ok({ items: data || [], total: count || 0, page, pageSize });
  } catch (e) {
    return fail(e instanceof Error ? e.message : '获取导入记录失败');
  }
}

export async function POST(request: NextRequest) {
  try {
    const operatorId = getCurrentUserId(request);
    if (!operatorId) return fail('未登录', 401);

    const body = await request.json();
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('import_logs')
      .insert({
        type: body.type || 'store_products',
        store_id: body.store_id || null,
        store_name: body.store_name || null,
        file_name: body.file_name || null,
        total_rows: body.total_rows || 0,
        matched_count: body.matched_count || 0,
        unmatched_count: body.unmatched_count || 0,
        unmatched_data: body.unmatched_data || null,
        status: body.status || 'success',
        error_message: body.error_message || null,
        operator_id: operatorId,
        operator_name: body.operator_name || null,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return ok(data);
  } catch (e) {
    return fail(e instanceof Error ? e.message : '创建导入记录失败');
  }
}
