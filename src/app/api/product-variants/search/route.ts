import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// GET /api/product-variants/search?q=xxx
// Search product variants by product name + variant attributes (color, size, sku)
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();

    if (!q) {
      return ok({ items: [], total: 0 });
    }

    // Search products by name or sku
    const { data: products, error: prodErr } = await client
      .from('products')
      .select('id, name, sku')
      .or(`name.ilike.%${q}%,sku.ilike.%${q}%`)
      .limit(20);

    if (prodErr) throw new Error(prodErr.message);

    if (!products || products.length === 0) {
      return ok({ items: [], total: 0 });
    }

    const productIds = products.map((p: { id: string }) => p.id);

    // Get variants for matched products
    const { data: variants, error: varErr } = await client
      .from('product_variants')
      .select('id, sku, product_id, color, size, status')
      .in('product_id', productIds)
      .or(`sku.ilike.%${q}%,color.ilike.%${q}%,size.ilike.%${q}%`)
      .limit(50);

    if (varErr) throw new Error(varErr.message);

    // Also search variants by sku/color/size directly (for when product name doesn't match but variant does)
    const { data: directVariants, error: directErr } = await client
      .from('product_variants')
      .select('id, sku, product_id, color, size, status')
      .or(`sku.ilike.%${q}%,color.ilike.%${q}%,size.ilike.%${q}%`)
      .limit(50);

    if (directErr) throw new Error(directErr.message);

    // Merge and deduplicate
    const allVariants = [...(variants || []), ...(directVariants || [])];
    const seen = new Set<string>();
    const uniqueVariants = allVariants.filter((v: { id: string }) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });

    // Get product names for all variants
    const allProductIds = [...new Set(uniqueVariants.map((v: { product_id: string }) => v.product_id))];
    const { data: allProducts } = await client
      .from('products')
      .select('id, name, sku')
      .in('id', allProductIds);

    const productMap: Record<string, { name: string; sku: string }> = {};
    for (const p of (allProducts || [])) {
      productMap[p.id] = { name: p.name || '', sku: p.sku || '' };
    }

    const result = uniqueVariants.map((v: { id: string; sku: string; product_id: string; color: string | null; size: string | null; status: string }) => ({
      variant_id: v.id,
      variant_sku: v.sku,
      product_id: v.product_id,
      product_name: productMap[v.product_id]?.name || '',
      product_sku: productMap[v.product_id]?.sku || '',
      color: v.color,
      size: v.size,
      status: v.status,
      label: `${productMap[v.product_id]?.name || ''} ${v.color || ''} ${v.size || ''} (${v.sku})`,
    }));

    return ok({ items: result, total: result.length });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
