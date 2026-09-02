import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Material } from '@/lib/types';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const fields = ['name', 'type', 'url', 'content', 'source', 'mid_platform_id', 'product_id', 'brand_id', 'metadata', 'is_local_override'];
    for (const f of fields) {
      if (body[f] !== undefined) updateData[f] = body[f];
    }

    const { data, error } = await client.from('materials').update(updateData).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('素材不存在', 404);

    return ok(data[0] as Material, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { error } = await client.from('materials').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
