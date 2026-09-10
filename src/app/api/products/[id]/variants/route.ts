import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// GET /api/products/[id]/variants
// Returns all variants for a product (for product detail view)
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client
      .from('product_variants')
      .select('id, sku, name, attributes, is_active')
      .eq('product_id', id)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);

    return ok(data || []);
  } catch (e) {
    return fail((e as Error).message);
  }
}
