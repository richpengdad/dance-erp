import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Product } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('products')
      .select('*, brand:brands(id, name), company:companies(id, name, code)')
      .eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('产品不存在', 404);

    return ok(data as Product);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// Product data is read-only - local editing is disabled
export async function PUT() {
  return fail('产品数据只读，禁止本地编辑', 403);
}

// Product data is read-only - local deletion is disabled
export async function DELETE() {
  return fail('产品数据只读，禁止本地删除', 403);
}
