import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getMidPlatformToken } from '@/lib/mid-platform-auth';
import { getCurrentUserId } from '@/lib/auth';
import type { NextRequest } from 'next/server';

const MID_API_BASE = process.env.MID_PLATFORM_URL || 'https://saas.203erp.com';

interface JstSku {
  sku: string;
  shopSku: string;
  enabled: boolean;
  propertiesValue: string | null;
  pic: string | null;
  shopPrice: number | null;
}

interface JstSpu {
  name: string;
  spu: string;
  shopSpu: string;
  enabled: boolean;
  salePriceMin: number | null;
  salePriceMax: number | null;
  skuList: JstSku[];
}

interface JstResponse {
  code: number;
  message: string;
  success: boolean;
  data: { hasNext: boolean; totalPage: string; list: JstSpu[] };
}

async function fetchJstProducts(shopId: string, token: string): Promise<JstSpu[]> {
  const allSpus: JstSpu[] = [];
  let currPage = 1;
  while (true) {
    const res = await fetch(`${MID_API_BASE}/openapi/v1/doas/product/store/page`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ currPage, pageSize: 50, shopId: Number(shopId) }),
    });
    if (!res.ok) throw new Error(`聚水潭API返回 ${res.status}`);
    const json = (await res.json()) as JstResponse;
    if (json.code !== 0 || !json.success) throw new Error(`聚水潭API错误: ${json.message}`);
    allSpus.push(...(json.data.list || []));
    if (!json.data.hasNext || currPage >= Number(json.data.totalPage)) break;
    currPage++;
  }
  return allSpus;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = getCurrentUserId(request as NextRequest);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const dryRun = body.dryRun === true;

    // 1. 获取店铺信息
    const { data: store, error: storeErr } = await client
      .from('stores').select('id, name, jst_shop_id, link_mode, currency')
      .eq('id', id).maybeSingle();
    if (storeErr) throw new Error(storeErr.message);
    if (!store) return fail('店铺不存在', 404);
    if (!store.jst_shop_id) return fail('该店铺未配置聚水潭ID', 400);

    // 2. 调用聚水潭API获取全量数据
    const token = await getMidPlatformToken();
    const jstSpus = await fetchJstProducts(store.jst_shop_id, token);

    if (jstSpus.length === 0) {
      return ok({ storeName: store.name, totalSpus: 0, totalSkus: 0, matchedSkus: 0, unmatchedSkus: 0, unmatchedSkuList: [] });
    }

    // 3. 扁平化所有SKU
    const allSkus = jstSpus.flatMap(s =>
      (s.skuList || []).map(sk => ({ jstSku: sk, jstSpu: s }))
    );

    // 4. 用 api.sku 匹配 product_variants.sku（分批查询避免URL超长）
    const skuCodes = [...new Set(allSkus.map(f => (f.jstSku.sku || '').trim()).filter(Boolean))];
    const variantMap = new Map<string, { id: string; product_id: string }>();

    for (let i = 0; i < skuCodes.length; i += 50) {
      const batch = skuCodes.slice(i, i + 50);
      const { data: variants, error } = await client
        .from('product_variants').select('id, sku, product_id').in('sku', batch);
      if (!error && variants) {
        for (const v of variants as { id: string; sku: string; product_id: string }[]) {
          variantMap.set(v.sku, { id: v.id, product_id: v.product_id });
        }
      }
    }

    // 5. 区分匹配/未匹配
    const matched = allSkus.filter(f => {
      const code = (f.jstSku.sku || '').trim();
      return code && variantMap.has(code);
    });
    const unmatched = allSkus.filter(f => {
      const code = (f.jstSku.sku || '').trim();
      return !code || !variantMap.has(code);
    });

    const unmatchedSkuList = unmatched.map(f => ({
      sku: f.jstSku.sku,
      shopSku: f.jstSku.shopSku,
      spu: f.jstSpu.spu,
      name: f.jstSpu.name,
      propertiesValue: f.jstSku.propertiesValue || '',
    }));

    // 6. dryRun = 仅预览
    if (dryRun) {
      return ok({
        storeName: store.name,
        jstShopId: store.jst_shop_id,
        currentLinkMode: store.link_mode,
        totalSpus: jstSpus.length,
        totalSkus: allSkus.length,
        matchedSpus: new Set(matched.map(f => variantMap.get((f.jstSku.sku || '').trim())!.product_id)).size,
        unmatchedSpus: jstSpus.filter(s => !matched.some(m => m.jstSpu === s)).length,
        matchedSkus: matched.length,
        unmatchedSkus: unmatched.length,
        unmatchedSkuList,
        dryRun: true,
      });
    }

    // 7. 正式同步：简单直接
    // 7a. 查已有的 store_products（避免重复创建）
    const { data: existingSps } = await client
      .from('store_products').select('id, product_id').eq('store_id', id);
    const existingSpMap = new Map<string, string>();
    for (const sp of (existingSps || []) as { id: string; product_id: string }[]) {
      existingSpMap.set(sp.product_id, sp.id);
    }

    // 7b. 按 product_id 分组匹配的 SKU
    const productGroups = new Map<string, typeof matched>();
    for (const f of matched) {
      const pid = variantMap.get((f.jstSku.sku || '').trim())!.product_id;
      const group = productGroups.get(pid) || [];
      group.push(f);
      productGroups.set(pid, group);
    }

    const nowIso = new Date().toISOString();
    let createdSpus = 0, createdSkus = 0;
    const errors: string[] = [];

    // 7c. 逐个产品处理
    for (const [productId, flatSkus] of productGroups) {
      let spId = existingSpMap.get(productId);
      const shopSpu = flatSkus[0].jstSpu.shopSpu;
      const listingName = flatSkus[0].jstSpu.name;
      const enabled = flatSkus[0].jstSpu.enabled;

      // 没有就创建 store_product，有就更新
      if (!spId) {
        const { data: newSp, error: spErr } = await client.from('store_products').insert({
          store_id: id,
          product_id: productId,
          platform_product_id: shopSpu,
          shop_spu: shopSpu,
          listing_title: listingName,
          status: enabled ? 'listed' : 'unlisted',
          currency: store.currency || 'USD',
          created_at: nowIso,
          updated_at: nowIso,
        }).select('id').single();
        if (spErr) { errors.push(`创建store_product失败: ${spErr.message}`); continue; }
        spId = newSp.id;
        createdSpus++;
      } else {
        await client.from('store_products').update({
          shop_spu: shopSpu,
          platform_product_id: shopSpu,
          listing_title: listingName,
          status: enabled ? 'listed' : 'unlisted',
          updated_at: nowIso,
          last_sync_at: nowIso,
        }).eq('id', spId);
      }

      // 7d. 查已有的 shop_product_variants（避免重复创建）
      const { data: existingSpvs } = await client
        .from('shop_product_variants')
        .select('id, shop_sku').eq('store_product_id', spId);
      const existingSpvSkus = new Set(
        (existingSpvs || []).map((v: { shop_sku: string }) => v.shop_sku)
      );

      // 7e. 逐个SKU创建（已有的跳过）
      for (const f of flatSkus) {
        if (existingSpvSkus.has(f.jstSku.shopSku)) {
          // 已存在，更新
          const variantId = variantMap.get((f.jstSku.sku || '').trim())!.id;
          const existingSpv = (existingSpvs || []).find(
            (v: { shop_sku: string; id: string }) => v.shop_sku === f.jstSku.shopSku
          );
          if (existingSpv) {
            await client.from('shop_product_variants').update({
              product_variant_id: variantId,
              sale_price: f.jstSku.shopPrice != null ? String(f.jstSku.shopPrice) : null,
              status: f.jstSku.enabled ? 'listed' : 'unlisted',
              updated_at: nowIso,
            }).eq('id', existingSpv.id);
          }
          continue;
        }
        // 新建
        const variantId = variantMap.get((f.jstSku.sku || '').trim())!.id;
        const { error: vErr } = await client.from('shop_product_variants').insert({
          store_product_id: spId,
          product_variant_id: variantId,
          shop_sku: f.jstSku.shopSku,
          sale_price: f.jstSku.shopPrice != null ? String(f.jstSku.shopPrice) : null,
          status: f.jstSku.enabled ? 'listed' : 'unlisted',
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (vErr) { errors.push(`创建variant失败: ${vErr.message}, shopSku=${f.jstSku.shopSku}`); }
        else { createdSkus++; }
      }
    }

    // 7f. API中不再有的产品 → 下架
    const apiProductIds = new Set(productGroups.keys());
    for (const [productId, spId] of existingSpMap.entries()) {
      if (!apiProductIds.has(productId)) {
        await client.from('store_products')
          .update({ status: 'unlisted', updated_at: nowIso }).eq('id', spId);
      }
    }

    // 8. 更新店铺状态
    await client.from('stores').update({
      link_mode: 'jushuitan',
      jst_synced_at: nowIso,
      updated_at: nowIso,
    }).eq('id', id);

    return ok({
      totalSpus: jstSpus.length,
      totalSkus: allSkus.length,
      matchedSkus: matched.length,
      unmatchedSkus: unmatched.length,
      unmatchedSkuList,
      createdSpus,
      createdSkus,
      errors: errors.length > 0 ? errors : undefined,
      syncedAt: nowIso,
      dryRun: false,
    }, `同步完成：新增SPU ${createdSpus}，新增SKU ${createdSkus}`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = getCurrentUserId(request as NextRequest);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const { id } = await params;
    const { error } = await client.from('stores').update({
      link_mode: 'manual',
      jst_synced_at: null,
      updated_at: new Date().toISOString(),
    }).eq('id', id);
    if (error) throw new Error(error.message);
    return ok(null, '已解除聚水潭关联，切换为手动模式');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
