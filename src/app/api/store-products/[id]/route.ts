import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client
      .from('store_products')
      .select('*, store:stores(id, name, company:companies(id, name, code)), product:products(id, sku, name, name_en, category, brand:brands(id, name), cost_price, cost_currency, images, attributes), shop_product_variants(id, store_product_id, product_variant_id, shop_sku, sale_price, original_price, status, created_at, updated_at, product_variant:product_variants(id, sku, name, attributes, is_active))')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return fail('未找到记录', 404);

    // Permission check
    const userId = getCurrentUserId(request);
    let isEditable = false;
    if (userId) {
      if (isAdminUser(userId)) {
        isEditable = true;
      } else {
        const { data: userStore } = await client
          .from('user_stores')
          .select('store_id')
          .eq('user_id', userId)
          .eq('store_id', data.store_id)
          .maybeSingle();
        isEditable = !!userStore;
      }
    }

    return ok({ ...data, isEditable });
  } catch (e) {
    return fail((e as Error).message);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: sp } = await client
        .from('store_products')
        .select('store_id')
        .eq('id', id)
        .maybeSingle();
      if (sp) {
        const { data: userStore } = await client
          .from('user_stores')
          .select('store_id')
          .eq('user_id', userId)
          .eq('store_id', sp.store_id)
          .maybeSingle();
        if (!userStore) return fail('无权编辑此店铺产品', 403);
      }
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.listing_title !== undefined) updateData.listing_title = body.listing_title || null;
    if (body.listing_url !== undefined) updateData.listing_url = body.listing_url || null;
    if (body.currency !== undefined) updateData.currency = body.currency;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.package_box_id !== undefined) updateData.package_box_id = body.package_box_id || null;

    const { data, error } = await client
      .from('store_products')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    // Update variants if provided
    if (body.variants && Array.isArray(body.variants)) {
      // Delete existing variants
      await client.from('shop_product_variants').delete().eq('store_product_id', id);

      if (body.variants.length > 0) {
        const variantRecords = body.variants.map((v: { product_variant_id: string; shop_sku?: string; sale_price?: string; original_price?: string; status?: string }) => ({
          store_product_id: id,
          product_variant_id: v.product_variant_id,
          shop_sku: v.shop_sku || null,
          sale_price: v.sale_price || null,
          original_price: v.original_price || null,
          status: v.status || 'pending',
        }));
        const { error: vErr } = await client.from('shop_product_variants').insert(variantRecords);
        if (vErr) throw new Error(vErr.message);
      }
    }

    return ok(data, '更新成功');
  } catch (e) {
    return fail((e as Error).message);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: sp } = await client
        .from('store_products')
        .select('store_id')
        .eq('id', id)
        .maybeSingle();
      if (sp) {
        const { data: userStore } = await client
          .from('user_stores')
          .select('store_id')
          .eq('user_id', userId)
          .eq('store_id', sp.store_id)
          .maybeSingle();
        if (!userStore) return fail('无权删除此店铺产品', 403);
      }
    }

    const { error } = await client.from('store_products').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message);
  }
}
