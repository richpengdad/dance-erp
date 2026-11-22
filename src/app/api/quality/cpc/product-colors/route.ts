import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId } from '@/lib/auth';

// GET /api/quality/cpc/product-colors?product_id=xxx
// Returns deduplicated color list from active product_variants' attributes
export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('product_id');

    if (!productId) return fail('缺少 product_id 参数');

    const { data: variants, error } = await client
      .from('product_variants')
      .select('attributes')
      .eq('product_id', productId)
      .eq('is_active', true);

    if (error) throw new Error(error.message);

    const colors = [...new Set(
      (variants || [])
        .map((v: { attributes: Record<string, unknown> | null }) => {
          const attrs = v.attributes;
          if (!attrs) return null;
          return (attrs.color as string) ?? (attrs['颜色'] as string) ?? null;
        })
        .filter((c: string | null): c is string => !!c)
    )];

    return ok({ colors: colors.map(c => ({ color: c })) });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
