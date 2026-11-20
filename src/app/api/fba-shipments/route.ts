import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import { generateShipmentNo } from '@/lib/fba-utils';
import { getUserStoreIds, isAdminUser, getCurrentUserId, requireStoreAccess } from '@/lib/auth';
import * as XLSX from 'xlsx';
import type { FbaShipment } from '@/lib/types';

// GET /api/fba-shipments — list
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);

    // Permission: non-admin users can only see their assigned stores' shipments
    const userStoreIds = await getUserStoreIds(request);
    const userId = getCurrentUserId(request);
    const isAdmin = isAdminUser(userId);

    let query = client
      .from('fba_shipments')
      .select('*', { count: 'exact' });

    // Filter by user's stores for non-admin users
    if (!isAdmin && userStoreIds !== null) {
      if (userStoreIds.length === 0) {
        return paginate([], 0, params.page, params.pageSize);
      }
      query = query.in('shop_id', userStoreIds);
    }

    if (params.search) {
      query = query.or(`shipment_no.ilike.%${params.search}%,plan_name.ilike.%${params.search}%`);
    }
    if (params.status) query = query.eq('status', params.status);

    const offset = (params.page - 1) * params.pageSize;
    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    // 独立查询店铺信息（避免 PostgREST 嵌套 select 失败）
    const shipments = (data as Record<string, unknown>[] | null) || [];
    const storeIds = [...new Set(shipments.map(s => s.shop_id).filter(Boolean))] as string[];
    let storeMap: Record<string, { id: string; name: string; store_code?: string }> = {};
    if (storeIds.length > 0) {
      const { data: stores } = await client
        .from('stores')
        .select('id, name, store_code')
        .in('id', storeIds);
      (stores || []).forEach((s: Record<string, unknown>) => {
        storeMap[s.id as string] = { id: s.id as string, name: s.name as string, store_code: s.store_code as string | undefined };
      });
    }
    const enrichedShipments = shipments.map(s => ({
      ...s,
      shop: storeMap[s.shop_id as string] || null,
    }));

    return paginate(enrichedShipments as unknown as FbaShipment[], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// POST /api/fba-shipments — create with Excel upload
export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const formData = await request.formData();
    const shopId = formData.get('shopId') as string;
    const planName = formData.get('planName') as string;
    const file = formData.get('file') as File;

    // B12: createdBy must come from server-side session, not client
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    if (!shopId || !planName) {
      return fail('店铺和计划名称为必填项');
    }

    // Permission check
    try {
      await requireStoreAccess(request, shopId);
    } catch (authErr) {
      return fail((authErr as Error).message, 403);
    }
    if (!file) {
      return fail('请上传发货计划 Excel 文件');
    }

    // 获取店铺信息（含 company_id）
    const { data: store } = await client
      .from('stores')
      .select('id, name, company_id')
      .eq('id', shopId)
      .maybeSingle();

    if (!store) {
      return fail('店铺不存在');
    }

    // 生成发货单号
    const shipmentNo = await generateShipmentNo(client);

    // 创建发货计划
    const { data: shipment, error: shipError } = await client
      .from('fba_shipments')
      .insert({
        shipment_no: shipmentNo,
        shop_id: shopId,
        company_id: store.company_id,
        plan_name: planName,
        status: 'draft',
        original_excel: file.name,
        created_by: userId,
      })
      .select('id')
      .single();

    if (shipError) throw new Error(shipError.message);
    if (!shipment) throw new Error('创建发货计划失败');

    // 解析 Excel
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(sheet, { defval: null });

    // 转换列名并构建 item 记录
    const { EXCEL_COLUMN_MAP, mapShopSkuToOriginalSku } = await import('@/lib/fba-utils');
    const items: Array<Record<string, unknown>> = [];
    let sortOrder = 0;

    for (const row of rows) {
      // 映射列名
      const mapped: Record<string, unknown> = {};
      for (const [excelCol, dbCol] of Object.entries(EXCEL_COLUMN_MAP)) {
        // 先精确匹配，再包含匹配（支持列名不完全一致但包含关键字）
        let key = Object.keys(row).find((k) => k.trim().toLowerCase() === excelCol.toLowerCase());
        if (!key) {
          key = Object.keys(row).find((k) => k.trim().includes(excelCol) || excelCol.includes(k.trim()));
        }
        if (key) {
          mapped[dbCol] = row[key];
        }
      }

      // Merchant SKU 为空则跳过
      const merchantSku = mapped.merchant_sku;
      if (!merchantSku || String(merchantSku).trim() === '') continue;

      // 实际补货数量为 0/空则跳过
      const actualQty = parseInt(String(mapped.actual_qty || '0'), 10);
      if (!actualQty || actualQty <= 0) continue;

      sortOrder++;
      const originalSku = mapShopSkuToOriginalSku(String(merchantSku).trim());

      items.push({
        shipment_id: shipment.id,
        fnsku: mapped.fnsku ? String(mapped.fnsku).trim() : null,
        merchant_sku: String(merchantSku).trim(),
        product_name: mapped.product_name ? String(mapped.product_name).trim() : null,
        asin: mapped.asin ? String(mapped.asin).trim() : null,
        price: mapped.price ? parseFloat(String(mapped.price)) : null,
        inbound: parseInt(String(mapped.inbound || '0'), 10) || 0,
        available: parseInt(String(mapped.available || '0'), 10) || 0,
        fc_transfer: parseInt(String(mapped.fc_transfer || '0'), 10) || 0,
        awd_stock: parseInt(String(mapped.awd_stock || '0'), 10) || 0,
        total_stock: parseInt(String(mapped.total_stock || '0'), 10) || 0,
        sales_30d: parseInt(String(mapped.sales_30d || '0'), 10) || 0,
        sellable_days: mapped.sellable_days ? parseFloat(String(mapped.sellable_days)) : null,
        suggested_qty: parseInt(String(mapped.suggested_qty || '0'), 10) || 0,
        actual_qty: actualQty,
        units_per_box: parseInt(String(mapped.units_per_box || '0'), 10) || 0,
        total_qty: parseInt(String(mapped.total_qty || '0'), 10) || actualQty,
        package_type: mapped.package_type ? String(mapped.package_type).trim() : null,
        original_sku: originalSku,
        sort_order: sortOrder,
        mapping_status: 'pending',
      });
    }

    if (items.length === 0) {
      return fail('Excel 中没有有效的发货明细行（Merchant SKU 和实际补货数量不能为空）');
    }

    // 批量插入 items
    const { error: itemsError } = await client
      .from('fba_shipment_items')
      .insert(items);

    if (itemsError) {
      // B16: 补偿式回滚 — 删除已创建的货件
      await client.from('fba_shipments').delete().eq('id', shipment.id);
      throw new Error(`插入发货明细失败: ${itemsError.message}`);
    }

    // 执行 SKU 映射：匹配 store_product_variants.shop_sku → product.sku
    const merchantSkus = items.map((i) => i.merchant_sku as string);

    // 查询 store_products 关联的 shop_product_variants（含产品规格SKU）
    const { data: spvData } = await client
      .from('shop_product_variants')
      .select('id, shop_sku, product_variant_id, store_products!inner(product_id, products!inner(sku))')
      .in('shop_sku', merchantSkus);

    // 查询 product_variants 以获取规格级 SKU
    const variantIds = (spvData || [])
      .map((spv) => (spv as Record<string, unknown>).product_variant_id as string)
      .filter(Boolean);
    let variantSkuMap: Record<string, { sku: string; product_id: string }> = {};
    if (variantIds.length > 0) {
      const { data: pvData } = await client
        .from('product_variants')
        .select('id, sku, product_id')
        .in('id', variantIds);
      for (const pv of (pvData || [])) {
        variantSkuMap[pv.id] = { sku: pv.sku, product_id: pv.product_id };
      }
    }

    // 构建 merchant_sku → original_sku 映射（使用规格级 SKU）
    const skuMap: Record<string, { original_sku: string; product_id: string; variant_id: string }> = {};
    for (const spv of (spvData || [])) {
      const sp = (spv as Record<string, unknown>).store_products as Record<string, unknown>;
      const product = sp?.products as Record<string, unknown>;
      const pvId = (spv as Record<string, unknown>).product_variant_id as string | null;
      const variantInfo = pvId ? variantSkuMap[pvId] : null;
      if (spv.shop_sku && product?.sku) {
        skuMap[spv.shop_sku] = {
          original_sku: variantInfo?.sku || (product.sku as string),
          product_id: sp?.product_id as string,
          variant_id: pvId || '',
        };
      }
    }

    // 如果直接匹配失败，尝试用 mapShopSkuToOriginalSku 的结果匹配 product_variants.sku
    const unmappedSkus = merchantSkus.filter((sku) => !skuMap[sku]);
    if (unmappedSkus.length > 0) {
      // B15: collect both regex-stripped and original SKUs for DB verification
      const originalSkus = unmappedSkus.map(mapShopSkuToOriginalSku);
      const allCandidateSkus = [...new Set([...originalSkus, ...unmappedSkus])];
      const { data: pvFallbackData } = await client
        .from('product_variants')
        .select('id, sku, product_id')
        .in('sku', allCandidateSkus);

      const variantFallbackMap: Record<string, { id: string; product_id: string; sku: string }> = {};
      for (const pv of (pvFallbackData || [])) {
        variantFallbackMap[pv.sku] = { id: pv.id, product_id: pv.product_id, sku: pv.sku };
      }

      for (const merchantSku of unmappedSkus) {
        // B15: try regex-stripped SKU first, then fall back to original merchant_sku
        const origSku = mapShopSkuToOriginalSku(merchantSku);
        const match = variantFallbackMap[origSku] || variantFallbackMap[merchantSku];
        if (match) {
          skuMap[merchantSku] = { original_sku: match.sku, product_id: match.product_id, variant_id: match.id };
        }
      }
    }

    // B16: 批量更新 mapping_status — 先批量标记 failed，再并行更新 mapped
    let mappedCount = 0;
    let failedCount = 0;
    const mappedSkus: string[] = [];
    const failedSkus: string[] = [];
    for (const item of items) {
      const merchantSku = item.merchant_sku as string;
      const match = skuMap[merchantSku];
      if (match) {
        mappedSkus.push(merchantSku);
      } else {
        failedSkus.push(merchantSku);
      }
    }

    // Batch update all failed items in one query
    if (failedSkus.length > 0) {
      await client
        .from('fba_shipment_items')
        .update({ mapping_status: 'failed' })
        .eq('shipment_id', shipment.id)
        .in('merchant_sku', failedSkus);
      failedCount = failedSkus.length;
    }

    // Parallel update mapped items (each has different product_id/variant_id)
    if (mappedSkus.length > 0) {
      await Promise.all(mappedSkus.map((merchantSku) => {
        const match = skuMap[merchantSku];
        return client
          .from('fba_shipment_items')
          .update({
            product_id: match.product_id,
            variant_id: match.variant_id || null,
            original_sku: match.original_sku,
            mapping_status: 'mapped',
          })
          .eq('shipment_id', shipment.id)
          .eq('merchant_sku', merchantSku);
      }));
      mappedCount = mappedSkus.length;
    }

    // 更新发货计划总件数
    const totalItems = items.reduce((sum, i) => sum + (i.actual_qty as number), 0);
    await client
      .from('fba_shipments')
      .update({ total_items: totalItems })
      .eq('id', shipment.id);

    // 创建待办：FBA 货件待装箱
    try {
      const { createTodo } = await import('@/lib/todo-service');
      await createTodo({
        userId: userId,
        type: 'fba_boxing',
        title: `FBA 货件 ${shipmentNo} 待完成装箱`,
        subtitle: `共 ${items.length} 条明细，${totalItems} 件商品`,
        priority: 'medium',
        actionType: 'link',
        linkUrl: `/fba-shipments/${shipment.id}`,
        context: { shipment_id: shipment.id, shipment_no: shipmentNo, store_name: store.name },
        sourceType: 'fba_shipment',
        sourceId: shipment.id,
      });
    } catch { /* todo creation failure should not block main flow */ }

    return ok({
      id: shipment.id,
      shipment_no: shipmentNo,
      total_items: totalItems,
      total_rows: items.length,
      mapped: mappedCount,
      mapping_failed: failedCount,
    }, `发货计划创建成功：${items.length} 条明细，SKU 映射成功 ${mappedCount} 条，失败 ${failedCount} 条`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
