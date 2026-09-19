import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// GET /api/product-variants/search?q=xxx
// Search product variants by product name + variant sku/name/color/size
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();

    if (!q) {
      return ok({ items: [], total: 0 });
    }

    // 1. Search variants directly by sku, name, or attributes (color/size in jsonb)
    //    Use PostgREST or filter on jsonb fields via ->> operator
    const { data: directVariants, error: directErr } = await client
      .from('product_variants')
      .select('id, sku, name, product_id, attributes, is_active')
      .or(`sku.ilike.%${q}%,name.ilike.%${q}%`)
      .limit(50);

    if (directErr) throw new Error(directErr.message);

    // 2. Search products by name or sku, then get their variants
    const { data: products, error: prodErr } = await client
      .from('products')
      .select('id, name, sku')
      .or(`name.ilike.%${q}%,sku.ilike.%${q}%`)
      .limit(20);

    if (prodErr) throw new Error(prodErr.message);

    let productVariants: Array<{
      id: string;
      sku: string;
      name: string | null;
      product_id: string;
      attributes: Record<string, string> | null;
      is_active: boolean;
    }> = [];

    if (products && products.length > 0) {
      const productIds = products.map((p: { id: string }) => p.id);
      const { data: pVariants, error: pVarErr } = await client
        .from('product_variants')
        .select('id, sku, name, product_id, attributes, is_active')
        .in('product_id', productIds)
        .limit(50);

      if (pVarErr) throw new Error(pVarErr.message);
      productVariants = pVariants || [];
    }

    // 3. Merge and deduplicate
    const allVariants = [...(directVariants || []), ...productVariants];
    const seen = new Set<string>();
    const uniqueVariants = allVariants.filter((v: { id: string }) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });

    // 4. Get product names for all variants
    const allProductIds = [...new Set(uniqueVariants.map((v: { product_id: string }) => v.product_id))];
    const productMap: Record<string, { name: string; sku: string }> = {};

    if (allProductIds.length > 0) {
      const { data: allProducts } = await client
        .from('products')
        .select('id, name, sku')
        .in('id', allProductIds);

      for (const p of (allProducts || [])) {
        productMap[p.id] = { name: p.name || '', sku: p.sku || '' };
      }
    }

    // 5. Build result with color/size extracted from attributes
    const result = uniqueVariants.map((v: {
      id: string;
      sku: string;
      name: string | null;
      product_id: string;
      attributes: Record<string, string> | null;
      is_active: boolean;
    }) => {
      const attrs = v.attributes || {};
      return {
        variant_id: v.id,
        variant_sku: v.sku,
        variant_name: v.name || '',
        product_id: v.product_id,
        product_name: productMap[v.product_id]?.name || '',
        product_sku: productMap[v.product_id]?.sku || '',
        color: attrs.color || null,
        size: attrs.size || null,
        is_active: v.is_active,
      };
    });

    return ok({ items: result, total: result.length });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
