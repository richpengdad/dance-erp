import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// GET /api/store-products/product-variants?productId=xxx
// Returns all variants for a product (for the listing dialog)
export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');

    if (!productId) return fail('productId is required');

    const { data, error } = await client
      .from('product_variants')
      .select('id, product_id, sku, name, attributes, is_active')
      .eq('product_id', productId)
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);

    return ok(data || []);
  } catch (e) {
    return fail((e as Error).message);
  }
}
