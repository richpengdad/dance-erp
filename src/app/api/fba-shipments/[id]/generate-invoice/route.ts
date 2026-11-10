import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';
import * as XLSX from 'xlsx';

interface InvoiceProduct {
  nameCn: string;
  nameEn: string;
  hsCode: string;
  unitPrice: number | null;
  brandType: number | null;
  model: string;
  material: string;
  purpose: string;
  hasBattery: string;
  purchaseValue: number | null;
}

interface InvoiceSummary {
  totalBoxes: number | null;
  totalQty: number | null;
  totalValue: number | null;
  totalNetWeight: number | null;
  totalGrossWeight: number | null;
  cbm: number | null;
  warehouseCode: string;
}

interface InvoiceRequestBody {
  address: string;
  amazonRef: string;
  fbaId: string;
  products: InvoiceProduct[];
  summary: InvoiceSummary;
  boxIds: string[];
}

// POST /api/fba-shipments/[id]/generate-invoice — generate invoice Excel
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
        if (!userStore) return fail('无权生成此发货计划的发票', 403);
      }
    }

    const body = (await request.json()) as InvoiceRequestBody;
    const { address, amazonRef, fbaId, products, summary, boxIds } = body;

    if (!products || products.length === 0) {
      return fail('至少需要一条产品信息');
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    // Build worksheet data (AOA format)
    const dataRowCount = products.length;
    const lastDataRow = 4 + dataRowCount - 1; // 0-indexed, row 4 is first data row

    // Row 0: Title
    const titleRow: (string | number | null)[] = Array(20).fill(null);
    titleRow[0] = 'Invoice&Packing list';

    // Row 1: Header info (派送地址 + Amazon Reference)
    const headerRow1: (string | number | null)[] = Array(20).fill(null);
    headerRow1[0] = '派送地址：';
    headerRow1[1] = address || '';
    headerRow1[8] = 'Amazon Reference:';
    headerRow1[11] = amazonRef || '';

    // Row 2: FBA ID
    const headerRow2: (string | number | null)[] = Array(20).fill(null);
    headerRow2[8] = 'FBA ID:';
    headerRow2[11] = fbaId || '';

    // Row 3: Column headers
    const headerRow: (string | number | null)[] = [
      'FBA ID（必填）', '中文品名', '英文品名', '海关编码', '申报单价USD',
      '总箱数', '总数量', '申报总价USD', '总净重', '总毛重',
      'CBM', '仓库代码', '品牌', '品牌类型', '型号',
      '材料成分', '用途', '是否带电', '采购总货值(USD)', '产品图片',
    ];

    // Data rows
    const dataRows: (string | number | null)[][] = products.map((p, idx) => {
      const row: (string | number | null)[] = Array(20).fill(null);
      // Col 0: FBA ID (only first row, rest merged)
      if (idx === 0) {
        row[0] = boxIds.length > 0 ? boxIds.join('\n') : fbaId || '';
      }
      // Cols 1-4: per-product
      row[1] = p.nameCn || '';
      row[2] = p.nameEn || '';
      row[3] = p.hsCode || '';
      row[4] = p.unitPrice ?? null;
      // Cols 5-9: aggregate (only first row, rest merged)
      if (idx === 0) {
        row[5] = summary.totalBoxes ?? null;
        row[6] = summary.totalQty ?? null;
        row[7] = summary.totalValue ?? null;
        row[8] = summary.totalNetWeight ?? null;
        row[9] = summary.totalGrossWeight ?? null;
      }
      // Col 10: CBM (per row, but typically null)
      row[10] = idx === 0 ? (summary.cbm ?? null) : null;
      // Col 11: 仓库代码
      row[11] = summary.warehouseCode || '';
      // Cols 12-19: per-product
      row[12] = null; // 品牌
      row[13] = p.brandType ?? null; // 品牌类型
      row[14] = p.model || null; // 型号
      row[15] = p.material || null; // 材料成分
      row[16] = p.purpose || null; // 用途
      row[17] = p.hasBattery || null; // 是否带电
      row[18] = p.purchaseValue ?? null; // 采购总货值
      row[19] = null; // 产品图片
      return row;
    });

    // Combine all rows
    const aoa: (string | number | null)[][] = [titleRow, headerRow1, headerRow2, headerRow, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Set merges
    const merges: XLSX.Range[] = [
      // Title row: A1:T1
      { s: { r: 0, c: 0 }, e: { r: 0, c: 19 } },
      // 派送地址 label: A2:A3
      { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
      // 派送地址 value: B2:H3
      { s: { r: 1, c: 1 }, e: { r: 2, c: 7 } },
      // Amazon Reference label: I2:K2
      { s: { r: 1, c: 8 }, e: { r: 1, c: 10 } },
      // Amazon Reference value: L2:M2
      { s: { r: 1, c: 11 }, e: { r: 1, c: 12 } },
      // FBA ID label: I3:K3
      { s: { r: 2, c: 8 }, e: { r: 2, c: 10 } },
      // FBA ID value: L3:M3
      { s: { r: 2, c: 11 }, e: { r: 2, c: 12 } },
      // Empty merged pairs in header rows
      { s: { r: 1, c: 13 }, e: { r: 1, c: 14 } },
      { s: { r: 1, c: 15 }, e: { r: 1, c: 16 } },
      { s: { r: 1, c: 17 }, e: { r: 1, c: 18 } },
      { s: { r: 2, c: 13 }, e: { r: 2, c: 14 } },
      { s: { r: 2, c: 15 }, e: { r: 2, c: 16 } },
      { s: { r: 2, c: 17 }, e: { r: 2, c: 18 } },
    ];

    // Data row merges: FBA ID (col 0) and aggregate columns (cols 5-9)
    if (dataRowCount > 1) {
      merges.push({ s: { r: 4, c: 0 }, e: { r: lastDataRow, c: 0 } }); // FBA ID
      merges.push({ s: { r: 4, c: 5 }, e: { r: lastDataRow, c: 5 } }); // 总箱数
      merges.push({ s: { r: 4, c: 6 }, e: { r: lastDataRow, c: 6 } }); // 总数量
      merges.push({ s: { r: 4, c: 7 }, e: { r: lastDataRow, c: 7 } }); // 申报总价USD
      merges.push({ s: { r: 4, c: 8 }, e: { r: lastDataRow, c: 8 } }); // 总净重
      merges.push({ s: { r: 4, c: 9 }, e: { r: lastDataRow, c: 9 } }); // 总毛重
    }

    ws['!merges'] = merges;

    // Set column widths
    ws['!cols'] = [
      { wch: 25 }, // A: FBA ID
      { wch: 15 }, // B: 中文品名
      { wch: 18 }, // C: 英文品名
      { wch: 13 }, // D: 海关编码
      { wch: 12 }, // E: 申报单价USD
      { wch: 8 },  // F: 总箱数
      { wch: 8 },  // G: 总数量
      { wch: 12 }, // H: 申报总价USD
      { wch: 8 },  // I: 总净重
      { wch: 8 },  // J: 总毛重
      { wch: 6 },  // K: CBM
      { wch: 10 }, // L: 仓库代码
      { wch: 8 },  // M: 品牌
      { wch: 8 },  // N: 品牌类型
      { wch: 10 }, // O: 型号
      { wch: 12 }, // P: 材料成分
      { wch: 10 }, // Q: 用途
      { wch: 8 },  // R: 是否带电
      { wch: 14 }, // S: 采购总货值
      { wch: 12 }, // T: 产品图片
    ];

    // Create workbook
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');

    // Generate buffer
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const fileName = `invoice_${fbaId || id}_${dateStr}.xlsx`;
    const fileData = {
      name: fileName,
      type: 'invoice',
      size: buf.length,
      data: buf.toString('base64'),
    };

    // Save invoice file to shipment's generated_files
    const { data: shipment } = await client
      .from('fba_shipments')
      .select('generated_files')
      .eq('id', id)
      .maybeSingle();

    const existingFiles = (shipment?.generated_files as Array<{ name: string; type: string; size: number; data: string }>) || [];
    // Remove old invoice files, keep other files
    const otherFiles = existingFiles.filter((f) => f.type !== 'invoice');
    const updatedFiles = [...otherFiles, fileData];

    await client
      .from('fba_shipments')
      .update({ generated_files: updatedFiles, updated_at: new Date().toISOString() })
      .eq('id', id);

    return ok({
      fileName,
      size: buf.length,
      data: buf.toString('base64'),
      productCount: products.length,
      boxCount: boxIds.length,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail(`生成发票失败: ${msg}`, 500);
  }
}
