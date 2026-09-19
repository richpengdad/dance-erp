import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';

// Helper: check if user has access to a shipment's store
async function checkShipmentAccess(request: NextRequest, client: ReturnType<typeof getSupabaseClient>, shipmentId: string): Promise<boolean> {
  const userId = getCurrentUserId(request);
  if (!userId) return false;
  if (isAdminUser(userId)) return true;
  const { data: shipment } = await client
    .from('fba_shipments')
    .select('shop_id')
    .eq('id', shipmentId)
    .maybeSingle();
  if (!shipment) return false;
  const { data: userStore } = await client
    .from('user_stores')
    .select('store_id')
    .eq('user_id', userId)
    .eq('store_id', shipment.shop_id)
    .maybeSingle();
  return !!userStore;
}

// PUT /api/fba-shipments/[id]/items/[itemId] — update single item (e.g. remap merchant_sku)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, itemId } = await params;
    const body = await request.json();

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权编辑此发货计划的商品', 403);
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

    let merchantSkuForMapping: string | null = null;

    // Remap: change merchant_sku and find matching product variant
    if (body.variant_id !== undefined) {
      updateData.variant_id = body.variant_id;

      if (body.variant_id) {
        const { data: variant, error: varErr } = await client
          .from('product_variants')
          .select('id, sku, name, product_id, attributes')
          .eq('id', body.variant_id)
          .maybeSingle();

        if (varErr) throw new Error(varErr.message);

        if (variant) {
          updateData.product_id = variant.product_id;
          updateData.original_sku = variant.sku;
          updateData.mapping_status = 'mapped';
          if (body.merchant_sku) {
            updateData.merchant_sku = body.merchant_sku;
            merchantSkuForMapping = body.merchant_sku;
          }

          // Also update product_name from variant's product if needed
          if (!body.product_name) {
            const { data: product } = await client
              .from('products')
              .select('name')
              .eq('id', variant.product_id)
              .maybeSingle();
            if (product) {
              const attrs = variant.attributes || {};
              const colorSize = [attrs.color, attrs.size].filter(Boolean).join(';');
              updateData.product_name = colorSize
                ? `${product.name} ${colorSize}`
                : product.name;
            }
          }
        }
      } else {
        updateData.product_id = null;
        updateData.original_sku = null;
        updateData.mapping_status = 'pending';
      }
    }

    if (body.merchant_sku !== undefined && body.variant_id === undefined) {
      updateData.merchant_sku = body.merchant_sku;
    }

    if (body.actual_qty !== undefined) {
      // Validate: can't be less than packed
      const { data: boxes } = await client
        .from('fba_shipment_boxes')
        .select('items')
        .eq('shipment_id', id);

      let packedQty = 0;
      for (const box of (boxes || [])) {
        if (box.items && Array.isArray(box.items)) {
          for (const bi of box.items) {
            if (bi.item_id === itemId) packedQty += bi.quantity;
          }
        }
      }
      if (body.actual_qty < packedQty) {
        return fail(`发货数量不能小于已装箱数量（${packedQty}）`, 400);
      }
      updateData.actual_qty = body.actual_qty;
    }

    if (body.product_name !== undefined) updateData.product_name = body.product_name;
    if (body.units_per_box !== undefined) updateData.units_per_box = body.units_per_box;

    const { data, error } = await client
      .from('fba_shipment_items')
      .update(updateData)
      .eq('id', itemId)
      .eq('shipment_id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    // Auto-create store product mapping when remapping
    if (body.variant_id && merchantSkuForMapping && (body.variant_id as string)) {
      await autoCreateStoreProductMapping(client, id, body.variant_id, merchantSkuForMapping);
    }

    // Recalculate shipment total_items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('actual_qty')
      .eq('shipment_id', id);

    const totalItems = (items || []).reduce((sum: number, it: { actual_qty: number }) => sum + it.actual_qty, 0);
    await client.from('fba_shipments').update({ total_items: totalItems }).eq('id', id);

    return ok(data, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

/**
 * Auto-create store_products + shop_product_variants when matching an unmapped SKU.
 * One mid-platform variant can map to multiple store SKUs (e.g. 0001-pu, 0001-pu-a).
 * Dedup key: (store_product_id, product_variant_id, shop_sku)
 */
async function autoCreateStoreProductMapping(
  client: ReturnType<typeof getSupabaseClient>,
  shipmentId: string,
  variantId: string,
  merchantSku: string,
) {
  // 1. Get shipment's shop_id (store_id)
  const { data: shipment, error: shipErr } = await client
    .from('fba_shipments')
    .select('shop_id')
    .eq('id', shipmentId)
    .maybeSingle();

  if (shipErr || !shipment?.shop_id) return;

  const storeId = shipment.shop_id;

  // 2. Get variant's product_id
  const { data: variant, error: varErr } = await client
    .from('product_variants')
    .select('product_id')
    .eq('id', variantId)
    .maybeSingle();

  if (varErr || !variant?.product_id) return;

  const productId = variant.product_id;

  // 3. Find or create store_products (store + product)
  const { data: existingStoreProduct } = await client
    .from('store_products')
    .select('id')
    .eq('store_id', storeId)
    .eq('product_id', productId)
    .neq('status', 'deleted')
    .maybeSingle();

  let storeProductId: string;

  if (existingStoreProduct) {
    storeProductId = existingStoreProduct.id;
  } else {
    // Get product name for listing_title
    const { data: product } = await client
      .from('products')
      .select('name, sku')
      .eq('id', productId)
      .maybeSingle();

    const { data: newStoreProduct, error: createErr } = await client
      .from('store_products')
      .insert({
        store_id: storeId,
        product_id: productId,
        listing_title: product?.name || '',
        status: 'listed',
      })
      .select('id')
      .single();

    if (createErr || !newStoreProduct) return;
    storeProductId = newStoreProduct.id;
  }

  // 4. Find or create shop_product_variants (store_product + variant + shop_sku)
  //    Dedup by (store_product_id, product_variant_id, shop_sku) — allows same
  //    variant with different shop_sku values
  const { data: existingVariant } = await client
    .from('shop_product_variants')
    .select('id')
    .eq('store_product_id', storeProductId)
    .eq('product_variant_id', variantId)
    .eq('shop_sku', merchantSku)
    .maybeSingle();

  if (!existingVariant) {
    await client
      .from('shop_product_variants')
      .insert({
        store_product_id: storeProductId,
        product_variant_id: variantId,
        shop_sku: merchantSku,
        status: 'listed',
      });
  }
}

// DELETE /api/fba-shipments/[id]/items/[itemId] — delete single item
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id, itemId } = await params;

    // Permission check
    if (!(await checkShipmentAccess(request, client, id))) {
      return fail('无权删除此发货计划的商品', 403);
    }

    const { error } = await client
      .from('fba_shipment_items')
      .delete()
      .eq('id', itemId)
      .eq('shipment_id', id);

    if (error) throw new Error(error.message);

    // Recalculate shipment total_items
    const { data: items } = await client
      .from('fba_shipment_items')
      .select('actual_qty')
      .eq('shipment_id', id);

    const totalItems = (items || []).reduce((sum: number, it: { actual_qty: number }) => sum + it.actual_qty, 0);
    await client.from('fba_shipments').update({ total_items: totalItems }).eq('id', id);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
