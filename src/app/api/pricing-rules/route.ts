import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate, getQueryParams } from '@/lib/api';
import type { PricingRule } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const client = getSupabaseClient();
    const params = getQueryParams(request);
    const offset = (params.page - 1) * params.pageSize;

    let query = client.from('pricing_rules').select('*, company:companies(id, name), brand:brands(id, name), platform:platforms(id, name, code)', { count: 'exact' });

    if (params.search) {
      query = query.or(`name.ilike.%${params.search}%`);
    }
    if (params.companyId) query = query.eq('company_id', params.companyId);
    if (params.ruleType) query = query.eq('rule_type', params.ruleType);
    if (params.status === 'active') query = query.eq('is_active', true);
    if (params.status === 'inactive') query = query.eq('is_active', false);

    query = query.order('priority', { ascending: false }).range(offset, offset + params.pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return paginate((data as PricingRule[]) || [], count || 0, params.page, params.pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || !body.rule_type || !body.company_id || !body.config) {
      return fail('规则名称、类型、公司和配置为必填项');
    }

    const { data, error } = await client.from('pricing_rules').insert({
      name: body.name,
      rule_type: body.rule_type,
      company_id: body.company_id,
      brand_id: body.brand_id || null,
      platform_id: body.platform_id || null,
      target_currency: body.target_currency || 'USD',
      config: body.config,
      is_active: body.is_active ?? true,
      priority: body.priority || 0,
    }).select();

    if (error) throw new Error(error.message);

    return ok(data[0] as PricingRule, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
