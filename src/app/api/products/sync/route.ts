import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

const MID_PLATFORM_BASE_URL = process.env.MID_PLATFORM_URL || 'http://120.24.111.67:8001';
const MID_PLATFORM_API_PATH = '/openapi/v1/doas/product/page';

// 日期格式化: yyyy-MM-dd HH:mm:ss
function formatDateToString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hour = String(d.getHours()).padStart(2, '0');
  const minute = String(d.getMinutes()).padStart(2, '0');
  const second = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

interface MidPlatformItem {
  productId: string;
  productName: string;
  mainImageList?: string[];
  spuList?: string[];
  category?: string;
  brand?: string;
  colorList?: string[];
  sizeList?: string[];
  styleList?: string[];
  saleSeason?: string;
  saleBand?: string;
  listingDate?: string;
  weight?: number | string | null;
  status?: number;
  modifiedTime?: string;
  skuList?: Array<{
    sku: string;
    color: string;
    size: string;
    status: number;
  }>;
}

interface MidPlatformResponse {
  code?: number;
  message?: string;
  success?: boolean;
  resultCode?: number;
  resultStr?: string;
  data: {
    currPage: string;
    pageSize: string;
    totalCount: string;
    totalPage: string;
    hasNext: boolean;
    list: MidPlatformItem[];
  } | null;
}

// 单产品 upsert
async function upsertProduct(
  client: ReturnType<typeof getSupabaseClient>,
  item: MidPlatformItem,
  companyId: string
): Promise<void> {
  const sku = item.spuList?.[0] || String(item.productId);

  // 尝试匹配本地品牌
  let brandId: string | null = null;
  if (item.brand) {
    const { data: brand } = await client
      .from('brands')
      .select('id')
      .eq('name', item.brand)
      .maybeSingle();
    brandId = brand?.id || null;
  }

  const productData = {
    sku,
    name: item.productName,
    category: item.category || null,
    brand_id: brandId,
    company_id: companyId,
    images: item.mainImageList || [],
    attributes: {
      colorList: item.colorList || [],
      sizeList: item.sizeList || [],
      styleList: item.styleList || [],
      saleSeason: item.saleSeason || null,
      saleBand: item.saleBand || null,
      weight: item.weight ?? null,
      listingDate: item.listingDate || null,
      brandName: item.brand || null,
    },
    status: item.status === 2 ? 'active' : 'inactive',
    mid_platform_id: String(item.productId),
    sync_at: new Date().toISOString(),
  };

  // Upsert 产品 (sku + company_id)
  const { data: product, error: productError } = await client
    .from('products')
    .upsert(productData, { onConflict: 'sku,company_id' })
    .select('id')
    .single();

  if (productError) throw new Error(`upsert product failed: ${productError.message}`);

  // 同步规格
  if (item.skuList && Array.isArray(item.skuList)) {
    const validSkus = item.skuList.filter((v) => v.sku && v.sku.trim());

    if (validSkus.length > 0) {
      // 先删除旧规格
      await client.from('product_variants').delete().eq('product_id', product.id);

      const variantRecords = validSkus.map((v) => ({
        product_id: product.id,
        sku: v.sku,
        name: `${v.color} / ${v.size}`,
        attributes: { color: v.color, size: v.size, status: v.status },
        is_active: v.status === 1,
      }));

      const { error: variantError } = await client
        .from('product_variants')
        .insert(variantRecords);

      if (variantError) throw new Error(`insert variants failed: ${variantError.message}`);
    }
  }
}

// 同步主函数
async function syncProducts(companyId: string, syncType: 'FULL' | 'INCREMENTAL') {
  const client = getSupabaseClient();

  let modifiedBegin: string;
  let modifiedEnd: string;

  if (syncType === 'INCREMENTAL') {
    // 增量同步: 从上次同步时间开始
    const { data } = await client
      .from('products')
      .select('sync_at')
      .eq('company_id', companyId)
      .order('sync_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    modifiedBegin = data?.sync_at ? formatDateToString(data.sync_at) : '2020-01-01 00:00:00';
  } else {
    // 全量同步: 使用宽日期范围
    modifiedBegin = '2020-01-01 00:00:00';
  }
  modifiedEnd = formatDateToString(new Date());

  let currPage = 1;
  const pageSize = 50;
  let totalSynced = 0;
  let totalFailed = 0;
  let hasMore = true;

  while (hasMore) {
    const requestBody = {
      currPage: String(currPage),
      pageSize: String(pageSize),
      modifiedBegin,
      modifiedEnd,
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    // 正式环境授权（上线前开启）
    // const authKey = process.env.MID_PLATFORM_AUTH_KEY;
    // if (authKey) {
    //   headers['Authorization'] = `Bearer ${authKey}`;
    // }

    const response = await fetch(`${MID_PLATFORM_BASE_URL}${MID_PLATFORM_API_PATH}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      throw new Error(`中台接口返回 ${response.status}`);
    }

    const result: MidPlatformResponse = await response.json();

    // Handle both success and error response formats
    if (result.resultCode !== undefined && result.resultCode !== 0) {
      throw new Error(`中台接口错误: ${result.resultStr || '未知错误'}`);
    }
    if (!result.success || result.code !== 0) {
      throw new Error(`中台接口错误: ${result.message || '未知错误'}`);
    }
    if (!result.data || !result.data.list) {
      break;
    }

    const { list, hasNext } = result.data;

    for (const item of list) {
      try {
        await upsertProduct(client, item, companyId);
        totalSynced++;
      } catch (err) {
        console.error(`同步产品失败 ${item.productId}:`, err);
        totalFailed++;
      }
    }

    hasMore = hasNext;
    currPage++;

    // 安全限制: 最多同步 100 页 (5000 条)
    if (currPage > 100) break;
  }

  // 记录同步日志
  const { data: logData } = await client.from('sync_logs').insert({
    sync_type: syncType,
    company_id: companyId,
    total_count: totalSynced + totalFailed,
    success_count: totalSynced,
    fail_count: totalFailed,
    status: totalFailed > 0 ? (totalSynced > 0 ? 'partial' : 'failed') : 'success',
    message: `同步完成，成功 ${totalSynced} 条，失败 ${totalFailed} 条`,
  }).select('id').single();

  return {
    synced: totalSynced,
    failed: totalFailed,
    sync_log_id: logData?.id || null,
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const companyId: string = body.company_id;
    const syncType: 'FULL' | 'INCREMENTAL' = body.sync_type || 'FULL';

    if (!companyId) return fail('公司ID为必填项');

    const result = await syncProducts(companyId, syncType);

    return ok(result, `成功同步 ${result.synced} 条产品数据${result.failed > 0 ? `，失败 ${result.failed} 条` : ''}`);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes('fetch') || msg.includes('connect') || msg.includes('ECONNREFUSED') || msg.includes('timeout')) {
      return fail(`无法连接数据中台: ${msg}`, 502);
    }
    return fail(msg, 500);
  }
}
