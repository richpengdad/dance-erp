import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';
import * as XLSX from 'xlsx';

// POST /api/fba-shipments/[id]/generate — generate 3 Excel files
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Permission check
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);
    if (!isAdminUser(userId)) {
      const { data: ship } = await client
        .from('fba_shipments')
        .select('shop_id')
        .eq('id', id)
        .maybeSingle();
      if (ship) {
        const { data: userStore } = await client
          .from('user_stores')
          .select('store_id')
          .eq('user_id', userId)
          .eq('store_id', ship.shop_id)
          .maybeSingle();
        if (!userStore) return fail('无权生成此发货计划的文件', 403);
      }
    }

    // 获取发货计划
    const { data: shipment, error: shipErr } = await client
      .from('fba_shipments')
      .select('*, shop:stores(id, name, store_code)')
      .eq('id', id)
      .maybeSingle();

    if (shipErr) throw new Error(shipErr.message);
    if (!shipment) return fail('发货计划不存在', 404);

    // 获取 items（按 sort_order 排序）
    const { data: items, error: itemsErr } = await client
      .from('fba_shipment_items')
      .select('*')
      .eq('shipment_id', id)
      .order('sort_order', { ascending: true });

    if (itemsErr) throw new Error(`获取发货明细失败: ${itemsErr.message}`);

    // 确保 items 按 sort_order 正序排列（与上传 Excel 的行序一致）
    const itemList = (items || []).slice().sort((a, b) => {
      const sa = (a as { sort_order?: number }).sort_order ?? 0;
      const sb = (b as { sort_order?: number }).sort_order ?? 0;
      return sa - sb;
    });
    if (itemList.length === 0) return fail('没有发货明细数据，请先上传发货计划Excel');

    // 聚水潭文件只包含已映射的项（有有效的变体SKU）
    const mappedItems = itemList.filter(
      (item) => item.mapping_status === 'mapped' && item.original_sku && item.original_sku !== item.merchant_sku
    );

    // 查询店铺产品的包装盒配置（通过 merchant_sku → shop_product_variants → store_products → package_boxes）
    const productIds = [...new Set(itemList.map((it) => it.product_id).filter(Boolean))] as string[];
    const packageBoxMap: Record<string, { name: string; length_cm: string | null; width_cm: string | null; height_cm: string | null; weight_kg: string | null }> = {};

    if (productIds.length > 0) {
      // Fetch store_products with package_box_id, then fetch package_boxes separately
      const { data: spData } = await client
        .from('store_products')
        .select('id, product_id, package_box_id')
        .eq('store_id', shipment.shop_id)
        .in('product_id', productIds)
        .not('package_box_id', 'is', null);

      if (spData) {
        const pbIds = [...new Set(spData.map((sp: { package_box_id: string }) => sp.package_box_id).filter(Boolean))] as string[];
        let pbData: Array<{ id: string; name: string; length_cm: string | null; width_cm: string | null; height_cm: string | null; weight_kg: string | null }> = [];
        if (pbIds.length > 0) {
          const { data: pbResult } = await client
            .from('package_boxes')
            .select('id, name, length_cm, width_cm, height_cm, weight_kg')
            .in('id', pbIds);
          pbData = pbResult || [];
        }
        const pbMap = Object.fromEntries(pbData.map((p) => [p.id, p]));
        for (const sp of spData) {
          const row = sp as { product_id: string; package_box_id: string };
          const pb = pbMap[row.package_box_id];
          if (pb && row.product_id) {
            packageBoxMap[row.product_id] = { name: pb.name, length_cm: pb.length_cm, width_cm: pb.width_cm, height_cm: pb.height_cm, weight_kg: pb.weight_kg };
          }
        }
      }
    }

    // 获取 boxes
    const { data: boxes, error: boxesErr } = await client
      .from('fba_shipment_boxes')
      .select('*')
      .eq('shipment_id', id)
      .order('box_no', { ascending: true });

    if (boxesErr) throw new Error(`获取装箱数据失败: ${boxesErr.message}`);

    const boxList = boxes || [];
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    // ==================== 1. 亚马逊上传模板 ====================
    const amazonWs = XLSX.utils.book_new();

    // 固定行
    const amazonData: (string | number)[][] = [
      ['Default prep owner', 'Seller'],
      ['Default labeling owner', 'Seller'],
      [],
      ['Merchant SKU', 'Quantity', 'Expiration date', 'Manufacturing lot code', 'Units per box', 'Number of boxes', 'Box length (in)', 'Box width (in)', 'Box height (in)', 'Box weight (lb)'],
    ];

    // 数据行
    for (const item of itemList) {
      const it = item as Record<string, unknown>;
      amazonData.push([
        String(it.merchant_sku || ''),
        Number(it.actual_qty) || 0,
        '', '', '', '', '', '', '', '',
      ]);
    }

    const amazonSheet = XLSX.utils.aoa_to_sheet(amazonData);
    XLSX.utils.book_append_sheet(amazonWs, amazonSheet, 'Create workflow – template');

    // ==================== 2. 聚水潭上传模板（仅已映射项） ====================
    const jstData: (string | number)[][] = [
      ['商品编码', '数量', '产品'],
    ];

    for (const item of mappedItems) {
      const it = item as Record<string, unknown>;
      jstData.push([
        String(it.original_sku || ''),
        Number(it.actual_qty) || 0,
        String(it.product_name || ''),
      ]);
    }

    const jstSheet = XLSX.utils.aoa_to_sheet(jstData);
    const jstWs = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(jstWs, jstSheet, 'Sheet1');

    // ==================== 3. 标签组模板 ====================
    const labelData: (string | number)[][] = [
      ['No.', 'FNSKU', 'Merchant SKU', '产品', '单箱数量', '总数量', '包装盒'],
    ];

    let no = 1;
    for (const item of itemList) {
      const it = item as Record<string, unknown>;
      const productId = it.product_id as string | null;
      const pkgBox = productId ? packageBoxMap[productId] : null;
      const pkgName = pkgBox?.name || it.package_type || '';
      labelData.push([
        no++,
        String(it.fnsku || ''),
        String(it.merchant_sku || ''),
        String(it.product_name || ''),
        Number(it.units_per_box) || 0,
        Number(it.total_qty) || Number(it.actual_qty) || 0,
        String(pkgName),
      ]);
    }

    const labelSheet = XLSX.utils.aoa_to_sheet(labelData);
    const labelWs = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(labelWs, labelSheet, '标签组');

    // ==================== 生成 Buffer ====================
    const amazonBuf = XLSX.write(amazonWs, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const jstBuf = XLSX.write(jstWs, { type: 'buffer', bookType: 'xls' }) as Buffer;
    const labelBuf = XLSX.write(labelWs, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    // 文件信息（base64 编码，前端可预览和下载）
    const files = [
      {
        name: `amazon_upload_${dateStr}.xlsx`,
        type: 'amazon',
        size: amazonBuf.length,
        data: amazonBuf.toString('base64'),
        preview: amazonData.slice(3, 3 + Math.min(itemList.length, 20)).map((row) => ({
          merchant_sku: row[0],
          quantity: row[1],
        })),
      },
      {
        name: `jushuitan_upload_${dateStr}.xls`,
        type: 'jushuitan',
        size: jstBuf.length,
        data: jstBuf.toString('base64'),
        preview: jstData.slice(1, 1 + Math.min(mappedItems.length, 20)).map((row) => ({
          original_sku: row[0],
          quantity: row[1],
          product_name: row[2],
        })),
      },
      {
        name: `label_group_${dateStr}.xlsx`,
        type: 'label',
        size: labelBuf.length,
        data: labelBuf.toString('base64'),
        preview: labelData.slice(1, 1 + Math.min(itemList.length, 20)).map((row) => ({
          no: row[0],
          fnsku: row[1],
          merchant_sku: row[2],
          product_name: row[3],
          units_per_box: row[4],
          total_qty: row[5],
          package_type: row[6],
        })),
      },
    ];

    // 更新发货计划状态 + 保存生成的文件到数据库
    await client
      .from('fba_shipments')
      .update({ status: 'generated', generated_files: files, updated_at: new Date().toISOString() })
      .eq('id', id);

    return ok({
      shipment_no: shipment.shipment_no,
      plan_name: shipment.plan_name,
      total_items: itemList.length,
      total_boxes: boxList.length,
      mapped_items: mappedItems.length,
      unmapped_count: itemList.length - mappedItems.length,
      files,
    }, itemList.length - mappedItems.length > 0
      ? `发货文件已生成，其中聚水潭文件包含 ${mappedItems.length} 条已映射商品，${itemList.length - mappedItems.length} 条未映射商品未包含`
      : '发货文件已生成');

    // 更新货件状态为 generated
    await client.from('fba_shipments').update({ status: 'generated' }).eq('id', id);

    // 自动完成装箱待办
    try {
      const { completeTodosBySource, createTodo } = await import('@/lib/todo-service');
      await completeTodosBySource('fba_shipment', id, userId || 'u-admin');

      // 创建待办：填写头程物流信息
      await createTodo({
        userId: userId || 'u-admin',
        type: 'fba_logistics',
        title: `FBA 货件 ${shipment.shipment_no} 待填写头程物流`,
        subtitle: `箱单已生成，共 ${boxList.length} 箱`,
        priority: 'high',
        actionType: 'form',
        linkUrl: `/fba-shipments/${id}`,
        formFields: {
          fields: [
            { name: 'carrier', label: '物流商', type: 'select', required: true, options: ['DHL', 'FedEx', 'UPS', '海运专线'] },
            { name: 'tracking_no', label: '物流单号', type: 'text', required: true },
            { name: 'remark', label: '备注', type: 'text', required: false },
          ],
          submit_hint: '提交后货件状态将流转为「已发货」',
        },
        context: {
          shipment_id: id,
          shipment_no: shipment.shipment_no,
          store_name: (shipment.shop as { name?: string } | null)?.name || '',
          flow: { table: 'fba_shipments', id_key: 'shipment_id', set: { status: 'shipped' } },
        },
        sourceType: 'fba_shipment',
        sourceId: id,
      });
    } catch { /* todo creation failure should not block main flow */ }
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
