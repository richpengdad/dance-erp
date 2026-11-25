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
  sku: string;              // 线上商品编码 → 匹配 product_variants.sku
  shopSku: string;          // 平台店铺商品编码 → 店铺SKU (shop_sku)
  enabled: boolean;
  propertiesValue: string | null;
  pic: string | null;
  shopPrice: number | null;
  outerSkuCode: string | null;
  type: number;
}

interface JstSpu {
  coId: number;
  shopId: number;
  name: string;
  channel: string;
  spu: string;              // 线上款式编码 → 匹配 products.sku
  shopSpu: string;          // 平台店铺款式编码 → 店铺SPU (shop_spu)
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

    // 4. 匹配 SKU：api.sku → product_variants.sku（全局匹配，不依赖 SPU）
    const allSkuCodes = jstSpus
      .flatMap((s) => (s.skuList || []).map((sk) => sk.sku))
      .filter((v): v is string => !!v);

    let variantMap = new Map<string, { id: string; product_id: string }>();
    if (allSkuCodes.length > 0) {
      const { data: matchedVariants } = await client
        .from('product_variants')
        .select('id, sku, product_id')
        .in('sku', allSkuCodes);

      variantMap = new Map(
        (matchedVariants || []).map((v: { id: string; sku: string; product_id: string }) =>
          [v.sku, { id: v.id, product_id: v.product_id }]
        )
      );
    }

    // 5. 构建 SPU 级别匹配结果
    // 对每个 JST SPU，检查其 SKUs 是否有匹配，从匹配的 SKU 推导 product_id
    const matchedResults: MatchedSpu[] = jstSpus.map((jstSpu) => {
      const matchedSkus = (jstSpu.skuList || []).map((jstSku) => ({
        jstSku,
        variantId: jstSku.sku ? variantMap.get(jstSku.sku)?.id || null : null,
      }));

      // 从第一个匹配的 SKU 推导 product_id（产品管理的 SPU）
      let productId: string | null = null;
      const firstMatched = matchedSkus.find((mk) => mk.variantId);
      if (firstMatched?.jstSku.sku) {
        const v = variantMap.get(firstMatched.jstSku.sku);
        if (v) productId = v.product_id;
      }

      return { jstSpu, productId, matchedSkus };
    });

    // 7. 统计
    const totalSkus = jstSpus.reduce(
      (sum, s) => sum + (s.skuList?.length || 0), 0
    );
    const matchedSpuCount = matchedResults.filter((r) => r.productId).length;
    const unmatchedSpuCount = matchedResults.filter((r) => !r.productId).length;
    const matchedSkuCount = matchedResults.reduce(
      (sum, r) => sum + r.matchedSkus.filter((mk) => mk.variantId).length, 0
    );
    const unmatchedSkuCount = totalSkus - matchedSkuCount;

    const unmatchedSpuList = matchedResults
      .filter((r) => !r.productId)
      .map((r) => ({
        spu: r.jstSpu.spu,
        name: r.jstSpu.name,
        skuCount: r.jstSpu.skuList?.length || 0,
      }));

    const unmatchedSkuList = matchedResults.flatMap((r) =>
      r.matchedSkus
        .filter((mk) => !mk.variantId)
        .map((mk) => ({
          sku: mk.jstSku.sku,
          shopSku: mk.jstSku.shopSku,
          spu: r.jstSpu.spu,
          name: r.jstSpu.name,
          propertiesValue: mk.jstSku.propertiesValue || '',
        }))
    );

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
        unmatchedSkuList,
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
    // 按 product_id 去重（多个 JST SPU 可能映射到同一个产品）
    // 只为有匹配 SKU 的 SPU 创建记录，product_id 从匹配的 SKU 推导
    let createdSpus = 0;
    let createdSkus = 0;
    const errors: string[] = [];

    // 按 product_id 分组，合并同产品的 JST SPU
    const productGroupMap = new Map<string, MatchedSpu[]>();
    for (const r of matchedResults) {
      if (!r.productId) continue;
      const group = productGroupMap.get(r.productId) || [];
      group.push(r);
      productGroupMap.set(r.productId, group);
    }

    for (const [productId, group] of productGroupMap) {
      // 用第一个有 shopSpu 的 SPU 作为主 SPU 信息
      const primarySpu = group[0];
      const spId = `sp-${id}-${productId}`.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
      const { error: spErr } = await client.from('store_products').insert({
        id: spId,
        store_id: id,
        product_id: productId,
        platform_product_id: primarySpu.jstSpu.shopSpu,
        shop_spu: primarySpu.jstSpu.shopSpu,
        listing_title: primarySpu.jstSpu.name,
        listing_url: null,
        status: primarySpu.jstSpu.enabled ? 'listed' : 'unlisted',
        currency: store.currency || 'USD',
        price: primarySpu.jstSpu.salePriceMin?.toString() || null,
        compare_at_price: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (spErr) {
        const msg = `store_product 失败: ${spErr.message}, product_id=${productId}`;
        console.error(`[JST-Sync] ${msg}`);
        errors.push(msg);
        continue;
      }
      createdSpus++;

      // 收集该产品下所有匹配的 SKU（跨多个 JST SPU）
      const allMatchedSkus = group.flatMap((r) => r.matchedSkus);
      for (const mk of allMatchedSkus) {
        if (!mk.variantId) continue;
        const vId = `spv-${spId}-${mk.jstSku.shopSku}`
          .replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
        const { error: vErr } = await client
          .from('shop_product_variants')
          .insert({
            id: vId,
            store_product_id: spId,
            product_variant_id: mk.variantId,
            shop_sku: mk.jstSku.shopSku,
            sale_price: mk.jstSku.shopPrice?.toString() || null,
            original_price: null,
            status: mk.jstSku.enabled ? 'listed' : 'unlisted',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (vErr) {
          const msg = `variant 失败: ${vErr.message}, shopSku=${mk.jstSku.shopSku}`;
          console.error(`[JST-Sync] ${msg}`);
          errors.push(msg);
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
      unmatchedSkuList,
      createdSpus,
      createdSkus,
      errors: errors.length > 0 ? errors : undefined,
      syncedAt: new Date().toISOString(),
      dryRun: false,
    }, errors.length > 0
      ? `同步完成（${errors.length} 个错误）：创建 ${createdSpus} 个SPU、${createdSkus} 个SKU`
      : `同步完成：匹配 ${createdSpus} 个SPU、${createdSkus} 个SKU`);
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
