import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser, requireStoreAccess } from '@/lib/auth';
import * as XLSX from 'xlsx';

interface ImportRow {
  rowIndex: number;
  shopSku: string;
  midSku: string;
  salePrice: number | null;
}

interface UnmatchedRow {
  rowIndex: number;
  shopSku: string;
  midSku: string;
  salePrice: number | null;
  reason: string;
}

export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const formData = await request.formData();
    const shopId = formData.get('shopId') as string;
    const file = formData.get('file') as File;

    if (!shopId) return fail('请选择店铺');
    if (!file) return fail('请上传 Excel 文件');

    // Check store access
    if (!isAdminUser(userId)) {
      await requireStoreAccess(request, shopId);
    }

    const client = getSupabaseClient();

    // Get store info for currency
    const { data: store } = await client
      .from('stores')
      .select('id, name, currency')
      .eq('id', shopId)
      .single();
    if (!store) return fail('店铺不存在');
    const currency = store.currency || 'USD';

    // Parse Excel
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    if (rawRows.length === 0) return fail('Excel 文件没有数据行');

    // Normalize column names (handle various header formats)
    const rows: ImportRow[] = [];
    rawRows.forEach((raw, idx) => {
      const shopSku = String(
        raw['销售平台SKU'] || raw['店铺SKU'] || raw['店铺SKU'.trim()] || raw['shopSku'] || raw['Shop SKU'] || raw['ShopSKU'] || raw['店铺sku'] || raw['销售平台sku'] || ''
      ).trim();
      const midSku = String(
        raw['数据中台SKU'] || raw['中台SKU'] || raw['中台sku'] || raw['midSku'] || raw['Mid SKU'] || raw['MidSKU'] || raw['中台 SKU'] || raw['数据中台sku'] || ''
      ).trim();
      const salePriceRaw = String(
        raw['销售价'] || raw['售价'] || raw['sale_price'] || raw['SalePrice'] || raw['sale price'] || ''
      ).trim();
      const salePrice = salePriceRaw ? Number(salePriceRaw) : null;
      const validPrice = salePrice !== null && !isNaN(salePrice) && salePrice >= 0 ? salePrice : null;

      if (!midSku) return; // Skip rows without 中台SKU

      rows.push({ rowIndex: idx + 2, shopSku, midSku, salePrice: validPrice }); // +2 because row 1 is header, row 2 is first data
    });

    if (rows.length === 0) return fail('Excel 中没有有效的数据行（需要"中台SKU"列）');

    // Step 1: Deduplicate — keep last row for each midSku
    const skuMap = new Map<string, ImportRow>();
    let duplicateCount = 0;
    for (const row of rows) {
      if (skuMap.has(row.midSku)) duplicateCount++;
      skuMap.set(row.midSku, row);
    }

    // Step 2: Batch query all matching product_variants by SKU
    const midSkus = Array.from(skuMap.keys());
    const batchSize = 500;
    const variantMap = new Map<string, { id: string; product_id: string }>();

    for (let i = 0; i < midSkus.length; i += batchSize) {
      const batch = midSkus.slice(i, i + batchSize);
      const { data: variants } = await client
        .from('product_variants')
        .select('id, sku, product_id')
        .in('sku', batch);
      for (const v of variants || []) {
        variantMap.set(v.sku, { id: v.id, product_id: v.product_id });
      }
    }

    // Step 3: Group by product_id for batch shop_products lookup
    const productVariants = new Map<string, { variantId: string; midSku: string; shopSku: string; salePrice: number | null }>();
    const unmatchedRows: UnmatchedRow[] = [];
    let unmatchedCount = 0;

    for (const [midSku, row] of skuMap) {
      const variant = variantMap.get(midSku);
      if (!variant) {
        unmatchedCount++;
        unmatchedRows.push({
          rowIndex: row.rowIndex,
          shopSku: row.shopSku,
          midSku,
          salePrice: row.salePrice,
          reason: '中台SKU不存在',
        });
        continue;
      }
      productVariants.set(midSku, {
        variantId: variant.id,
        midSku,
        shopSku: row.shopSku,
        salePrice: row.salePrice,
      });
    }

    // Collect unique product_ids
    const productIds = new Set<string>();
    for (const midSku of skuMap.keys()) {
      const variant = variantMap.get(midSku);
      if (variant) productIds.add(variant.product_id);
    }

    // Step 4: Batch query existing shop_products for this store + products
    const productIdList = Array.from(productIds);
    const shopProductMap = new Map<string, string>(); // product_id -> shop_product_id

    for (let i = 0; i < productIdList.length; i += batchSize) {
      const batch = productIdList.slice(i, i + batchSize);
      const { data: existing } = await client
        .from('store_products')
        .select('id, product_id')
        .eq('store_id', shopId)
        .in('product_id', batch);
      for (const sp of existing || []) {
        shopProductMap.set(sp.product_id, sp.id);
      }
    }

    // Step 5: Create missing shop_products
    const newShopProducts: { id: string; product_id: string }[] = [];
    const missingProductIds = productIdList.filter((pid) => !shopProductMap.has(pid));
    if (missingProductIds.length > 0) {
      const inserts = missingProductIds.map((pid) => ({
        store_id: shopId,
        product_id: pid,
        status: 'listed',
        sales_level: '平销',
      }));
      const { data: created, error: createError } = await client
        .from('store_products')
        .insert(inserts)
        .select('id, product_id');
      if (createError) throw new Error(`创建店铺产品失败: ${createError.message}`);
      for (const sp of created || []) {
        shopProductMap.set(sp.product_id, sp.id);
        newShopProducts.push(sp);
      }
    }

    // Step 6: Batch query existing shop_product_variants
    const shopProductIds = Array.from(shopProductMap.values());
    const existingSpvMap = new Map<string, string>(); // "shopProductId:variantId" -> spv_id

    for (let i = 0; i < shopProductIds.length; i += batchSize) {
      const batch = shopProductIds.slice(i, i + batchSize);
      const { data: existing } = await client
        .from('shop_product_variants')
        .select('id, store_product_id, product_variant_id')
        .in('store_product_id', batch);
      for (const spv of existing || []) {
        existingSpvMap.set(`${spv.store_product_id}:${spv.product_variant_id}`, spv.id);
      }
    }

    // Step 7: Create or update shop_product_variants
    let variantCount = 0;
    let priceUpdatedCount = 0;
    const toInsert: { store_product_id: string; product_variant_id: string; shop_sku: string | null; sale_price: number; original_price: null; status: string; sales_level: string }[] = [];
    const toUpdate: { id: string; shop_sku: string | null; sale_price?: number; status: string }[] = [];

    for (const [midSku, info] of productVariants) {
      const variant = variantMap.get(midSku);
      if (!variant) continue;

      const shopProductId = shopProductMap.get(variant.product_id);
      if (!shopProductId) continue;

      const key = `${shopProductId}:${variant.id}`;
      const existingSpvId = existingSpvMap.get(key);

      if (existingSpvId) {
        // Update shop_sku, status to listed, and sale_price if provided
        const updateItem: { id: string; shop_sku: string | null; sale_price?: number; status: string } = {
          id: existingSpvId,
          shop_sku: info.shopSku || null,
          status: 'listed',
        };
        if (info.salePrice !== null) {
          updateItem.sale_price = info.salePrice;
          priceUpdatedCount++;
        }
        toUpdate.push(updateItem);
      } else {
        // Create new
        toInsert.push({
          store_product_id: shopProductId,
          product_variant_id: variant.id,
          shop_sku: info.shopSku || null,
          sale_price: info.salePrice ?? 0,
          original_price: null,
          status: 'listed',
          sales_level: '平销',
        });
        if (info.salePrice !== null) priceUpdatedCount++;
      }
      variantCount++;
    }

    // Batch insert
    for (let i = 0; i < toInsert.length; i += batchSize) {
      const batch = toInsert.slice(i, i + batchSize);
      const { error: insertError } = await client
        .from('shop_product_variants')
        .insert(batch);
      if (insertError) throw new Error(`创建店铺规格失败: ${insertError.message}`);
    }

    // Batch update
    for (const item of toUpdate) {
      const updateData: Record<string, unknown> = { shop_sku: item.shop_sku, status: item.status };
      if (item.sale_price !== undefined) updateData.sale_price = item.sale_price;
      const { error: updateError } = await client
        .from('shop_product_variants')
        .update(updateData)
        .eq('id', item.id);
      if (updateError) throw new Error(`更新店铺规格失败: ${updateError.message}`);
    }

    // ── 待办/提醒触发点 ──
    const operatorId = userId!;

    // 1. 导入完成提醒
    try {
      const { createReminder, createTodo } = await import('@/lib/todo-service');
      await createReminder({
        userId: operatorId,
        type: 'info',
        title: `店铺产品导入完成 — ${store.name}`,
        content: `成功导入 ${productIds.size} 个产品，${variantCount} 条规格${priceUpdatedCount > 0 ? `，更新 ${priceUpdatedCount} 条售价` : ''}${unmatchedCount > 0 ? `，${unmatchedCount} 条未匹配` : ''}${duplicateCount > 0 ? `，${duplicateCount} 条重复已去重` : ''}。`,
        sourceType: 'store_product_import',
        sourceId: `import-${shopId}-${Date.now()}`,
      });

      // 2. 未匹配 SKU 待办
      if (unmatchedCount > 0 && unmatchedRows.length > 0) {
        await createTodo({
          userId: operatorId,
          type: 'import_unmatched',
          title: `处理未匹配 SKU（${store.name}）`,
          subtitle: `${unmatchedCount} 条 SKU 无法匹配中台产品`,
          priority: 'medium',
          actionType: 'form',
          linkUrl: `/products/store-products?store=${shopId}`,
          formFields: {
            fields: [
              { name: 'action', label: '处理方式', type: 'select', required: true, options: ['已在平台补录', 'SKU有误已修正', '暂不处理'] },
              { name: 'remark', label: '备注', type: 'text', required: false },
            ],
            submit_hint: '提交后该待办将标记为已处理',
          },
          context: { shop_id: shopId, unmatched_count: unmatchedCount },
          sourceType: 'store_product_import',
          sourceId: `unmatched-${shopId}`,
        });
      }
    } catch { /* todo/reminder failure should not block import */ }

    // Write import log
    try {
      const totalRows = skuMap.size + duplicateCount;
      const matchedCount = totalRows - unmatchedCount;
      await getSupabaseClient().from('import_logs').insert({
        type: 'store_products',
        store_id: shopId,
        store_name: store.name,
        file_name: file.name,
        total_rows: totalRows,
        matched_count: matchedCount,
        unmatched_count: unmatchedCount,
        unmatched_data: unmatchedRows.length > 0 ? unmatchedRows : null,
        status: unmatchedCount > 0 ? 'partial' : 'success',
        operator_id: operatorId,
        operator_name: undefined,
      });
    } catch { /* import log failure should not block import */ }

    return ok({
      storeName: store.name,
      productCount: productIds.size,
      variantCount,
      priceUpdatedCount,
      unmatchedCount,
      duplicateCount,
      unmatchedRows,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return fail(`导入失败: ${msg}`);
  }
}
