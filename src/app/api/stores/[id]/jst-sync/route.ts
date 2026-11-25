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

    // 4. 扁平化所有 SKU，只取 api.sku 进行匹配（不依赖 API 的 SPU 结构）
    interface FlatSku {
      jstSku: JstSku;
      jstSpu: JstSpu;       // 保留引用，仅用于取 shopSpu / name 等辅助信息
    }
    const allFlatSkus: FlatSku[] = jstSpus.flatMap((s) =>
      (s.skuList || []).map((sk) => ({ jstSku: sk, jstSpu: s }))
    );

    const allSkuCodes = allFlatSkus
      .map((f) => (f.jstSku.sku || '').trim())
      .filter((v): v is string => v.length > 0);

    // 5. 匹配 SKU：api.sku → product_variants.sku
    // 分批查询避免 PostgREST URL 超长（每批 50 个）
    let variantMap = new Map<string, { id: string; product_id: string }>();
    if (allSkuCodes.length > 0) {
      const uniqueSkuCodes = [...new Set(allSkuCodes)];
      const BATCH_SIZE = 50;
      for (let i = 0; i < uniqueSkuCodes.length; i += BATCH_SIZE) {
        const batch = uniqueSkuCodes.slice(i, i + BATCH_SIZE);
        const { data: batchVariants, error: batchErr } = await client
          .from('product_variants')
          .select('id, sku, product_id')
          .in('sku', batch);

        if (batchErr) {
          console.error('[jst-sync] SKU匹配查询失败 batch', i, batchErr.message);
        }
        for (const v of (batchVariants || [])) {
          const row = v as { id: string; sku: string; product_id: string };
          variantMap.set(row.sku, { id: row.id, product_id: row.product_id });
        }
      }
    }

    // 6. 按 system product_id 分组匹配的 SKU（SPU 完全来自系统，不取 API 的 spu）
    const productGroupMap = new Map<string, FlatSku[]>();
    const matchedFlatSkus: FlatSku[] = [];
    const unmatchedFlatSkus: FlatSku[] = [];

    for (const f of allFlatSkus) {
      const skuCode = (f.jstSku.sku || '').trim();
      if (skuCode && variantMap.has(skuCode)) {
        const v = variantMap.get(skuCode)!;
        const group = productGroupMap.get(v.product_id) || [];
        group.push(f);
        productGroupMap.set(v.product_id, group);
        matchedFlatSkus.push(f);
      } else {
        unmatchedFlatSkus.push(f);
      }
    }

    // 7. 查询系统产品信息（用于 store_products 的 listing_title 等）
    const productIds = Array.from(productGroupMap.keys());
    let productInfoMap = new Map<string, { sku: string; name: string; cost_price: string | null }>();
    if (productIds.length > 0) {
      const { data: products } = await client
        .from('products')
        .select('id, sku, name, cost_price')
        .in('id', productIds);
      productInfoMap = new Map(
        (products || []).map((p: { id: string; sku: string; name: string; cost_price: string | null }) =>
          [p.id, { sku: p.sku, name: p.name, cost_price: p.cost_price }]
        )
      );
    }

    // 8. 统计
    const totalSkus = allFlatSkus.length;
    const matchedSpuCount = productGroupMap.size;
    const matchedSkuCount = matchedFlatSkus.length;
    const unmatchedSkuCount = unmatchedFlatSkus.length;

    // 未匹配 SPU 列表：从 API SPU 维度统计（哪些 API SPU 完全没有匹配上任何 SKU）
    const matchedSpuCodes = new Set(
      matchedFlatSkus.map((f) => f.jstSpu.spu)
    );
    const unmatchedSpuList = jstSpus
      .filter((s) => !matchedSpuCodes.has(s.spu))
      .map((s) => ({
        spu: s.spu,
        name: s.name,
        skuCount: s.skuList?.length || 0,
      }));

    const unmatchedSkuList = unmatchedFlatSkus.map((f) => ({
      sku: f.jstSku.sku,
      shopSku: f.jstSku.shopSku,
      spu: f.jstSpu.spu,
      name: f.jstSpu.name,
      propertiesValue: f.jstSku.propertiesValue || '',
    }));

    // 9. dryRun：仅返回预览
    if (dryRun) {
      return ok({
        storeName: store.name,
        jstShopId: store.jst_shop_id,
        currentLinkMode: store.link_mode,
        totalSpus: jstSpus.length,
        totalSkus,
        matchedSpus: matchedSpuCount,
        unmatchedSpus: unmatchedSpuList.length,
        matchedSkus: matchedSkuCount,
        unmatchedSkus: unmatchedSkuCount,
        unmatchedSpuList,
        unmatchedSkuList,
        dryRun: true,
      });
    }

    // 10. 增量同步：对比现有数据，已存在保留/更新，新增创建，消失的下架
    const { data: existingSps } = await client
      .from('store_products')
      .select('id, product_id, status')
      .eq('store_id', id);

    const existingSpMap = new Map<string, { id: string; status: string }>();
    for (const sp of (existingSps || [])) {
      existingSpMap.set((sp as { product_id: string; id: string; status: string }).product_id,
        { id: (sp as { id: string }).id, status: (sp as { status: string }).status });
    }

    const { data: existingSpvs } = await client
      .from('shop_product_variants')
      .select('id, store_product_id, shop_sku, product_variant_id, status')
      .in('store_product_id', existingSps?.map((sp: { id: string }) => sp.id) || ['__none__']);

    const existingSpvMap = new Map<string, { id: string; product_variant_id: string; status: string }>();
    for (const spv of (existingSpvs || [])) {
      const r = spv as { id: string; store_product_id: string; shop_sku: string; product_variant_id: string; status: string };
      existingSpvMap.set(`${r.store_product_id}::${r.shop_sku}`, {
        id: r.id, product_variant_id: r.product_variant_id, status: r.status,
      });
    }

    let createdSpus = 0, updatedSpus = 0, delistedSpus = 0;
    let createdSkus = 0, updatedSkus = 0, delistedSkus = 0;
    const errors: string[] = [];
    const nowIso = new Date().toISOString();
    const apiProductIds = new Set<string>(productGroupMap.keys());

    for (const [productId, flatSkus] of productGroupMap) {
      const productInfo = productInfoMap.get(productId);
      const firstFlat = flatSkus[0];
      const shopSpu = firstFlat.jstSpu.shopSpu;
      const listingName = productInfo?.name || firstFlat.jstSpu.name;
      const enabled = firstFlat.jstSpu.enabled;
      const salePriceMin = Math.min(...flatSkus.map((f) => f.jstSku.shopPrice).filter((p): p is number => p != null));
      const existing = existingSpMap.get(productId);

      if (existing) {
        const { error: upErr } = await client.from('store_products').update({
          shop_spu: shopSpu,
          platform_product_id: shopSpu,
          listing_title: listingName,
          status: enabled ? 'listed' : 'unlisted',
          price: flatSkus.length > 0 ? String(salePriceMin) : null,
          updated_at: nowIso,
          last_sync_at: nowIso,
        }).eq('id', existing.id);

        if (upErr) { errors.push(`更新 store_product 失败: ${upErr.message}, product_id=${productId}`); }
        else { updatedSpus++; }

        const apiShopSkus = new Set(flatSkus.map((f) => f.jstSku.shopSku));
        for (const f of flatSkus) {
          const variantId = variantMap.get(f.jstSku.sku)?.id;
          if (!variantId) continue;
          const key = `${existing.id}::${f.jstSku.shopSku}`;
          const existingSpv = existingSpvMap.get(key);
          if (existingSpv) {
            const { error: vUpErr } = await client.from('shop_product_variants').update({
              product_variant_id: variantId,
              sale_price: f.jstSku.shopPrice?.toString() || null,
              status: f.jstSku.enabled ? 'listed' : 'unlisted',
              updated_at: nowIso,
            }).eq('id', existingSpv.id);
            if (vUpErr) { errors.push(`更新 variant 失败: ${vUpErr.message}, shopSku=${f.jstSku.shopSku}`); }
            else { updatedSkus++; }
          } else {
            const vId = `spv-${existing.id}-${f.jstSku.shopSku}`.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
            const { error: vErr } = await client.from('shop_product_variants').insert({
              id: vId, store_product_id: existing.id, product_variant_id: variantId,
              shop_sku: f.jstSku.shopSku, sale_price: f.jstSku.shopPrice?.toString() || null,
              status: f.jstSku.enabled ? 'listed' : 'unlisted', created_at: nowIso, updated_at: nowIso,
            });
            if (vErr) { errors.push(`创建 variant 失败: ${vErr.message}, shopSku=${f.jstSku.shopSku}`); }
            else { createdSkus++; }
          }
        }
        for (const [key, spv] of existingSpvMap.entries()) {
          if (!key.startsWith(`${existing.id}::`)) continue;
          const sk = key.split('::')[1];
          if (!apiShopSkus.has(sk) && spv.status === 'listed') {
            await client.from('shop_product_variants').update({ status: 'unlisted', updated_at: nowIso }).eq('id', spv.id);
            delistedSkus++;
          }
        }
      } else {
        const spId = `sp-${id}-${productId}`.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
        const { error: spErr } = await client.from('store_products').insert({
          id: spId, store_id: id, product_id: productId,
          platform_product_id: shopSpu, shop_spu: shopSpu,
          listing_title: listingName, listing_url: null,
          status: enabled ? 'listed' : 'unlisted',
          currency: store.currency || 'USD',
          price: flatSkus.length > 0 ? String(salePriceMin) : null,
          compare_at_price: null, last_sync_at: nowIso, created_at: nowIso, updated_at: nowIso,
        });
        if (spErr) { errors.push(`创建 store_product 失败: ${spErr.message}, product_id=${productId}`); continue; }
        createdSpus++;

        for (const f of flatSkus) {
          const variantId = variantMap.get(f.jstSku.sku)?.id;
          if (!variantId) continue;
          const vId = `spv-${spId}-${f.jstSku.shopSku}`.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
          const { error: vErr } = await client.from('shop_product_variants').insert({
            id: vId, store_product_id: spId, product_variant_id: variantId,
            shop_sku: f.jstSku.shopSku, sale_price: f.jstSku.shopPrice?.toString() || null,
            original_price: null, status: f.jstSku.enabled ? 'listed' : 'unlisted',
            created_at: nowIso, updated_at: nowIso,
          });
          if (vErr) { errors.push(`创建 variant 失败: ${vErr.message}, shopSku=${f.jstSku.shopSku}`); }
          else { createdSkus++; }
        }
      }
    }

    // 11. API 中不再有但 DB 中仍在上架的产品 → 下架
    for (const [productId, existing] of existingSpMap.entries()) {
      if (!apiProductIds.has(productId) && existing.status === 'listed') {
        await client.from('store_products').update({ status: 'unlisted', updated_at: nowIso }).eq('id', existing.id);
        delistedSpus++;
      }
    }

    // 12. 更新店铺 link_mode
    await client.from('stores').update({
      link_mode: 'jushuitan', jst_synced_at: nowIso, updated_at: nowIso,
    }).eq('id', id);

    return ok({
      storeName: store.name,
      jstShopId: store.jst_shop_id,
      totalSpus: jstSpus.length,
      totalSkus,
      matchedSpus: matchedSpuCount,
      unmatchedSpus: unmatchedSpuList.length,
      matchedSkus: matchedSkuCount,
      unmatchedSkus: unmatchedSkuCount,
      unmatchedSpuList,
      unmatchedSkuList,
      createdSpus, updatedSpus, delistedSpus,
      createdSkus, updatedSkus, delistedSkus,
      errors: errors.length > 0 ? errors : undefined,
      syncedAt: nowIso,
      dryRun: false,
    }, `同步完成：新增SPU ${createdSpus}、更新 ${updatedSpus}、下架 ${delistedSpus}；新增SKU ${createdSkus}、更新 ${updatedSkus}、下架 ${delistedSkus}`);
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
