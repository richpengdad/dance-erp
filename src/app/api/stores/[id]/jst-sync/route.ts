import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getMidPlatformToken } from '@/lib/mid-platform-auth';

/**
 * 聚水潭店铺产品同步 API（通过数据中台封装接口）
 * POST /api/stores/[id]/jst-sync   — 同步（dryRun=true 时仅预览）
 * DELETE /api/stores/[id]/jst-sync — 解除聚水潭关联，切换回手动模式
 */

const MID_API_BASE = process.env.MID_PLATFORM_URL || 'https://saas.203erp.com';

interface JstSku {
  sku: string;              // 线上商品编码 → 店铺SKU (shop_sku)
  shopSku: string;          // 平台店铺商品编码
  enabled: boolean;
  propertiesValue: string | null;
  pic: string | null;
  shopPrice: number | null;
  outerSkuCode: string | null;
  type: number;
  linkSku: string | null;   // 系统商品编码 → 匹配 product_variants.sku
}

interface JstSpu {
  coId: number;
  shopId: number;
  name: string;
  channel: string;
  spu: string;              // 线上款式编码 → 店铺SPU (shop_spu, 非必填)
  shopSpu: string;          // 平台店铺款式编码
  linkSpu: string | null;   // 系统款式编码 → 匹配 products.sku
  modified: string;
  enabled: boolean;
  created: string;
  salePriceMin: number | null;
  salePriceMax: number | null;
  skuList: JstSku[];
}

interface JstResponse {
  code: number;
  message: string;
  success: boolean;
  data: {
    currPage: string;
    pageSize: string;
    totalCount: string;
    totalPage: string;
    hasNext: boolean;
    list: JstSpu[];
  };
}

async function fetchJstProducts(shopId: string, token: string): Promise<JstSpu[]> {
  const allSpus: JstSpu[] = [];
  let currPage = 1;
  const pageSize = 50;

  while (true) {
    const res = await fetch(`${MID_API_BASE}/openapi/v1/doas/product/store/page`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        currPage,
        pageSize,
        shopId: Number(shopId),
        modifiedBegin: null,
        modifiedEnd: null,
        spu: null,
        shopSpu: null,
        nameLike: null,
        name: null,
      }),
      redirect: 'follow',
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`聚水潭API返回 ${res.status}: ${text.slice(0, 200)}`);
    }

    const json = (await res.json()) as JstResponse;
    if (json.code !== 0 || !json.success) {
      throw new Error(`聚水潭API错误: ${json.message || '未知错误'}`);
    }

    allSpus.push(...(json.data.list || []));

    if (!json.data.hasNext || currPage >= Number(json.data.totalPage)) {
      break;
    }
    currPage++;
  }

  return allSpus;
}

interface MatchedSpu {
  jstSpu: JstSpu;
  productId: string | null;
  matchedSkus: Array<{
    jstSku: JstSku;
    variantId: string | null;
  }>;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const dryRun = body.dryRun === true;

    // 1. 获取店铺信息
    const { data: store, error: storeErr } = await client
      .from('stores')
      .select('id, name, jst_shop_id, link_mode, currency')
      .eq('id', id)
      .maybeSingle();

    if (storeErr) throw new Error(storeErr.message);
    if (!store) return fail('店铺不存在', 404);
    if (!store.jst_shop_id) return fail('该店铺未配置聚水潭ID，无法同步', 400);

    // 2. 通过数据中台 OAuth2 获取 access_token
    const token = await getMidPlatformToken();

    // 3. 调用数据中台封装的聚水潭产品接口
    const jstSpus = await fetchJstProducts(store.jst_shop_id, token);

    if (jstSpus.length === 0) {
      return ok({
        storeName: store.name,
        totalSpus: 0,
        totalSkus: 0,
        matchedSpus: 0,
        unmatchedSpus: 0,
        matchedSkus: 0,
        unmatchedSkus: 0,
        unmatchedSpuList: [],
        syncedAt: null,
      }, '聚水潭返回0个产品');
    }

    // 4. 匹配 SPU → products.sku（使用系统款式编码 linkSpu）
    const spuCodes = jstSpus
      .map((s) => s.linkSpu)
      .filter((v): v is string => !!v);

    let productMap = new Map<string, { id: string; sku: string }>();
    if (spuCodes.length > 0) {
      const { data: matchedProducts } = await client
        .from('products')
        .select('id, sku, name')
        .in('sku', spuCodes);

      productMap = new Map(
        (matchedProducts || []).map((p: { id: string; sku: string }) => [p.sku, p])
      );
    }

    // 5. 构建 SPU 级别匹配结果
    const matchedResults: MatchedSpu[] = jstSpus.map((jstSpu) => {
      const product = jstSpu.linkSpu ? productMap.get(jstSpu.linkSpu) : undefined;
      return {
        jstSpu,
        productId: product?.id || null,
        matchedSkus: (jstSpu.skuList || []).map((jstSku) => ({
          jstSku,
          variantId: null as string | null,
        })),
      };
    });

    // 6. 对匹配到的 SPU，进一步匹配 SKU → product_variants.sku（使用系统商品编码 linkSku）
    const matchedSpuResults = matchedResults.filter((r) => r.productId);
    if (matchedSpuResults.length > 0) {
      const allSkuCodes = matchedSpuResults.flatMap((r) =>
        r.matchedSkus
          .map((mk) => mk.jstSku.linkSku)
          .filter((v): v is string => !!v)
      );

      if (allSkuCodes.length > 0) {
        const { data: matchedVariants } = await client
          .from('product_variants')
          .select('id, sku, product_id')
          .in('sku', allSkuCodes);

        const variantMap = new Map<string, string>();
        for (const v of (matchedVariants || []) as Array<{
          id: string; sku: string; product_id: string;
        }>) {
          variantMap.set(`${v.product_id}:${v.sku}`, v.id);
        }

        for (const r of matchedSpuResults) {
          for (const mk of r.matchedSkus) {
            if (!mk.jstSku.linkSku) continue;
            const key = `${r.productId}:${mk.jstSku.linkSku}`;
            mk.variantId = variantMap.get(key) || null;
          }
        }
      }
    }

    // 7. 统计
    const totalSkus = jstSpus.reduce(
      (sum, s) => sum + (s.skuList?.length || 0), 0
    );
    const matchedSpuCount = matchedResults.filter((r) => r.productId).length;
    const unmatchedSpuCount = matchedResults.filter((r) => !r.productId).length;
    const matchedSkuCount = matchedSpuResults.reduce(
      (sum, r) => sum + r.matchedSkus.filter((mk) => mk.variantId).length, 0
    );
    const unmatchedSkuCount = totalSkus - matchedSkuCount;

    const unmatchedSpuList = matchedResults
      .filter((r) => !r.productId)
      .map((r) => ({
        spu: r.jstSpu.spu,
        linkSpu: r.jstSpu.linkSpu || '',
        name: r.jstSpu.name,
        skuCount: r.jstSpu.skuList?.length || 0,
      }));

    // 8. dryRun：仅返回预览
    if (dryRun) {
      return ok({
        storeName: store.name,
        jstShopId: store.jst_shop_id,
        currentLinkMode: store.link_mode,
        totalSpus: jstSpus.length,
        totalSkus,
        matchedSpus: matchedSpuCount,
        unmatchedSpus: unmatchedSpuCount,
        matchedSkus: matchedSkuCount,
        unmatchedSkus: unmatchedSkuCount,
        unmatchedSpuList,
        dryRun: true,
      });
    }

    // 9. 执行同步：先删除该店铺现有 store_products
    const { data: existingSps } = await client
      .from('store_products')
      .select('id')
      .eq('store_id', id);

    const existingSpIds = (existingSps || []).map(
      (sp: { id: string }) => sp.id
    );
    if (existingSpIds.length > 0) {
      await client.from('shop_product_variants')
        .delete().in('store_product_id', existingSpIds);
      await client.from('store_products')
        .delete().eq('store_id', id);
    }

    // 10. 创建新的 store_products + shop_product_variants
    let createdSpus = 0;
    let createdSkus = 0;

    for (const r of matchedSpuResults) {
      const spId = `sp-${id}-${r.jstSpu.spu}`
        .replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
      const { error: spErr } = await client.from('store_products').insert({
        id: spId,
        store_id: id,
        product_id: r.productId,
        platform_product_id: r.jstSpu.shopSpu,
        shop_spu: r.jstSpu.spu,           // 线上款式编码 → 店铺SPU
        listing_title: r.jstSpu.name,
        listing_url: null,
        status: r.jstSpu.enabled ? 'listed' : 'unlisted',
        currency: store.currency || 'USD',
        sale_price: r.jstSpu.salePriceMin?.toString() || null,
        original_price: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (spErr) {
        console.error(
          `[JST-Sync] store_product 失败: ${spErr.message}, spu=${r.jstSpu.spu}`
        );
        continue;
      }
      createdSpus++;

      for (const mk of r.matchedSkus) {
        if (!mk.variantId) continue;
        const vId = `spv-${spId}-${mk.jstSku.sku}`
          .replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
        const { error: vErr } = await client
          .from('shop_product_variants')
          .insert({
            id: vId,
            store_product_id: spId,
            product_variant_id: mk.variantId,
            shop_sku: mk.jstSku.sku,       // 线上商品编码 → 店铺SKU
            sale_price: mk.jstSku.shopPrice?.toString() || null,
            original_price: null,
            status: mk.jstSku.enabled ? 'listed' : 'unlisted',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (vErr) {
          console.error(
            `[JST-Sync] variant 失败: ${vErr.message}, sku=${mk.jstSku.sku}`
          );
        } else {
          createdSkus++;
        }
      }
    }

    // 11. 更新店铺 link_mode
    await client.from('stores').update({
      link_mode: 'jushuitan',
      jst_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', id);

    return ok({
      storeName: store.name,
      jstShopId: store.jst_shop_id,
      totalSpus: jstSpus.length,
      totalSkus,
      matchedSpus: matchedSpuCount,
      unmatchedSpus: unmatchedSpuCount,
      matchedSkus: matchedSkuCount,
      unmatchedSkus: unmatchedSkuCount,
      unmatchedSpuList,
      createdSpus,
      createdSkus,
      syncedAt: new Date().toISOString(),
      dryRun: false,
    }, `同步完成：匹配 ${createdSpus} 个SPU、${createdSkus} 个SKU`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data: store, error: storeErr } = await client
      .from('stores')
      .select('id, name, link_mode')
      .eq('id', id)
      .maybeSingle();

    if (storeErr) throw new Error(storeErr.message);
    if (!store) return fail('店铺不存在', 404);
    if (store.link_mode !== 'jushuitan') {
      return fail('该店铺当前不是聚水潭模式', 400);
    }

    const { error: updateErr } = await client.from('stores').update({
      link_mode: 'manual',
      jst_synced_at: null,
      updated_at: new Date().toISOString(),
    }).eq('id', id);

    if (updateErr) throw new Error(updateErr.message);

    return ok(null, '已解除聚水潭关联，切换为手动模式');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
