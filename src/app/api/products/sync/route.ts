import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getMidPlatformToken, clearMidPlatformToken } from '@/lib/mid-platform-auth';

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

/**
 * 调用中台产品列表接口（自动处理 OAuth2 授权和 401 重试）
 */
async function fetchProductPage(
  requestBody: Record<string, unknown>,
  retryCount = 0
): Promise<MidPlatformResponse> {
  const baseUrl = process.env.MID_PLATFORM_URL || 'https://saas.203erp.com';
  const apiPath = '/openapi/v1/doas/product/page';
  const accessToken = await getMidPlatformToken();

  const response = await fetch(`${baseUrl}${apiPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(30000),
  });

  // 处理 401 授权失效，清除缓存后重试一次
  if (response.status === 401 && retryCount < 1) {
    clearMidPlatformToken();
    return fetchProductPage(requestBody, retryCount + 1);
  }

  if (!response.ok) {
    throw new Error(`中台接口返回 ${response.status}: ${response.statusText}`);
  }

  return await response.json();
}

// 单产品 upsert (基于 mid_platform_id)
async function upsertProduct(
  client: ReturnType<typeof getSupabaseClient>,
  item: MidPlatformItem
): Promise<string> {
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
    company_id: 'c-default',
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
    status: 'active',
    mid_platform_id: String(item.productId),
    sync_at: new Date().toISOString(),
  };

  // Upsert 产品 (基于 mid_platform_id)
  const { data: product, error: productError } = await client
    .from('products')
    .upsert(productData, { onConflict: 'mid_platform_id' })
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

  return product.id;
}

// 同步主函数: 拉取中台全部产品, 对比更新, 标记已删除
async function syncProductsFromMidPlatform() {
  const client = getSupabaseClient();

  let currPage = 1;
  const pageSize = 50;
  let totalSynced = 0;
  let totalFailed = 0;
  let hasMore = true;
  const syncedMidIds = new Set<string>();
  const now = formatDateToString(new Date());

  while (hasMore) {
    const requestBody = {
      currPage: String(currPage),
      pageSize: String(pageSize),
      modifiedBegin: '2020-01-01 00:00:00',
      modifiedEnd: now,
    };

    const result = await fetchProductPage(requestBody);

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
        await upsertProduct(client, item);
        syncedMidIds.add(String(item.productId));
        totalSynced++;
      } catch (err) {
        console.error(`同步产品失败 ${item.productId}:`, err);
        totalFailed++;
      }
    }

    hasMore = hasNext;
    currPage++;

    // 安全限制: 最多同步 200 页 (10000 条)
    if (currPage > 200) break;
  }

  // 标记中台已删除的产品: 本地有 mid_platform_id 但不在同步集合中
  let markedDeleted = 0;
  if (syncedMidIds.size > 0) {
    // 查询本地所有非 deleted 且有 mid_platform_id 的产品
    const { data: localProducts } = await client
      .from('products')
      .select('id, mid_platform_id')
      .not('mid_platform_id', 'is', null)
      .neq('status', 'deleted');

    if (localProducts && localProducts.length > 0) {
      // 找出本地有但中台已删除的 mid_platform_id
      const toDeleteIds = localProducts
        .filter((p: { id: string; mid_platform_id: string | null }) =>
          p.mid_platform_id && !syncedMidIds.has(p.mid_platform_id))
        .map((p: { id: string }) => p.id);

      if (toDeleteIds.length > 0) {
        // 分批更新 (避免 IN 子句过长)
        const batchSize = 500;
        for (let i = 0; i < toDeleteIds.length; i += batchSize) {
          const batch = toDeleteIds.slice(i, i + batchSize);
          await client
            .from('products')
            .update({ status: 'deleted', updated_at: new Date().toISOString() })
            .in('id', batch);
        }
        markedDeleted = toDeleteIds.length;
      }
    }
  }

  // 记录同步日志
  const { data: logData } = await client.from('sync_logs').insert({
    sync_type: 'FULL',
    company_id: 'c-default',
    total_count: totalSynced + totalFailed,
    success_count: totalSynced,
    fail_count: totalFailed,
    status: totalFailed > 0 ? (totalSynced > 0 ? 'partial' : 'failed') : 'success',
    message: `同步完成，成功 ${totalSynced} 条，失败 ${totalFailed} 条，标记删除 ${markedDeleted} 条`,
  }).select('id').single();

  return {
    synced: totalSynced,
    failed: totalFailed,
    marked_deleted: markedDeleted,
    sync_log_id: logData?.id || null,
  };
}

export async function POST() {
  try {
    // 先测试授权是否可用
    try {
      await getMidPlatformToken();
    } catch (err) {
      const authMsg = (err as Error).message;
      // 记录授权失败日志
      const client = getSupabaseClient();
      await client.from('sync_logs').insert({
        sync_type: 'FULL',
        company_id: 'c-default',
        total_count: 0,
        success_count: 0,
        fail_count: 1,
        status: 'failed',
        message: `授权失败: ${authMsg}`,
      });
      return fail(
        `${authMsg}`,
        401
      );
    }

    const result = await syncProductsFromMidPlatform();

    // 同步失败提醒
    if (result.failed > 0) {
      try {
        const { createReminder } = await import('@/lib/todo-service');
        await createReminder({
          userId: 'u-admin',
          type: 'warning',
          title: `数据中台同步部分失败`,
          content: `同步完成：成功 ${result.synced} 条，失败 ${result.failed} 条，标记删除 ${result.marked_deleted} 条。请检查同步日志了解失败详情。`,
          sourceType: 'product_sync',
          sourceId: `sync-${result.sync_log_id || Date.now()}`,
        });
      } catch { /* reminder failure should not block sync */ }
    }

    return ok(result, `同步完成：更新/新增 ${result.synced} 条，失败 ${result.failed} 条，标记删除 ${result.marked_deleted} 条`);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes('授权') || msg.includes('401') || msg.includes('token')) {
      return fail(`中台授权失败: ${msg}`, 401);
    }
    if (msg.includes('fetch') || msg.includes('connect') || msg.includes('ECONNREFUSED') || msg.includes('timeout')) {
      return fail(`无法连接数据中台: ${msg}`, 502);
    }
    return fail(msg, 500);
  }
}
