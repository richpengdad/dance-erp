import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { Product } from '@/lib/types';

// Sync products from mid-platform via RESTful API
export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const companyId: string = body.company_id;
    const midPlatformUrl: string = body.mid_platform_url || process.env.MID_PLATFORM_URL || '';
    const apiKey: string = body.api_key || process.env.MID_PLATFORM_API_KEY || '';

    if (!companyId) return fail('公司ID为必填项');
    if (!midPlatformUrl) return fail('中台API地址未配置，请设置 MID_PLATFORM_URL 环境变量或通过 mid_platform_url 参数传入', 400);

    // Fetch product data from mid-platform
    const fetchUrl = `${midPlatformUrl}/products?company_id=${companyId}&limit=500`;
    let midData: Array<Record<string, unknown>> = [];

    try {
      const response = await fetch(fetchUrl, {
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      });

      if (response.ok) {
        const result = await response.json();
        midData = result.data || result.products || result || [];
      } else {
        // If mid-platform is not available, return informative message
        return fail(`中台接口返回 ${response.status}，请检查中台服务是否可用`, 502);
      }
    } catch (fetchErr) {
      // Mid-platform not reachable - return descriptive error
      return fail(`无法连接中台服务: ${(fetchErr as Error).message}。请确认中台地址正确且服务可用。`, 502);
    }

    if (!midData.length) {
      return ok({ synced: 0, message: '中台无数据可同步' }, '同步完成');
    }

    // Upsert products
    const records = midData.map((item: Record<string, unknown>) => ({
      sku: String(item.sku || item.product_code || ''),
      name: String(item.name || item.product_name || ''),
      name_en: String(item.name_en || item.product_name_en || ''),
      category: String(item.category || ''),
      brand_id: body.brand_id || null,
      company_id: companyId,
      description: String(item.description || ''),
      images: item.images || item.image_urls || null,
      attributes: item.attributes || item.specs || null,
      cost_price: item.cost_price || item.price || null,
      cost_currency: String(item.cost_currency || 'CNY'),
      status: 'active',
      mid_platform_id: String(item.id || item.product_id || ''),
      sync_at: new Date().toISOString(),
    })).filter((r: { sku: string }) => r.sku);

    if (!records.length) return fail('中台数据格式异常，无可同步产品');

    // Upsert by SKU + company_id
    const { data, error } = await client.from('products')
      .upsert(records, { onConflict: 'sku,company_id' })
      .select('id, sku');

    if (error) throw new Error(error.message);

    return ok({ synced: data?.length || 0, total: midData.length }, `成功同步 ${data?.length || 0} 条产品数据`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
