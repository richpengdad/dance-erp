import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';
import type { CpcCertificate } from '@/lib/types';

// GET /api/quality/cpc — list
export async function GET(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status') || ''; // normal | expired | applying
    const companyId = searchParams.get('companyId') || '';
    const brandId = searchParams.get('brandId') || '';
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = Math.min(parseInt(searchParams.get('pageSize') || '20', 10), 200);
    const sortBy = searchParams.get('sortBy') || 'expires_at';
    const sortOrder = searchParams.get('sortOrder') || 'asc';
    const offset = (page - 1) * pageSize;

    const today = new Date().toISOString().slice(0, 10);

    let query = client.from('cpc_certificates').select('*', { count: 'exact' });

    // 权限：非 admin 按公司范围过滤
    if (!isAdminUser(userId)) {
      // 获取用户所属公司
      const { data: userCompanies } = await client
        .from('user_stores')
        .select('stores!inner(company_id)')
        .eq('user_id', userId);
      const companyIds = [...new Set((userCompanies || []).flatMap((r: Record<string, unknown>) => {
        const stores = r.stores;
        if (Array.isArray(stores)) return stores.map((s: Record<string, unknown>) => s.company_id as string);
        if (stores && typeof stores === 'object') return [(stores as Record<string, unknown>).company_id as string];
        return [];
      }))];
      if (companyIds.length === 0) {
        return paginate([], 0, page, pageSize);
      }
      query = query.in('company_id', companyIds);
    }

    // 状态筛选（服务端按口径翻译）
    if (statusParam === 'applying') {
      query = query.eq('status', 'applying');
    } else if (statusParam === 'normal') {
      query = query.eq('status', 'valid').gte('expires_at', today);
    } else if (statusParam === 'expired') {
      query = query.eq('status', 'valid').lt('expires_at', today);
    }

    if (companyId) query = query.eq('company_id', companyId);
    if (brandId) query = query.eq('brand_id', brandId);

    // Search filter: find matching product IDs first, then filter certificates
    if (search) {
      const { data: matchingProducts } = await client
        .from('products')
        .select('id')
        .or(`sku.ilike.%${search}%,name.ilike.%${search}%`);
      const matchingIds = (matchingProducts || []).map((p: { id: string }) => p.id);
      if (matchingIds.length === 0) {
        return paginate([], 0, page, pageSize);
      }
      query = query.in('product_id', matchingIds);
    }

    // 排序
    query = query.order(sortBy, { ascending: sortOrder === 'asc' });
    query = query.range(offset, offset + pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    // 独立查询关联的产品信息（避免 PostgREST 嵌套查询问题）
    const productIds = [...new Set((data || []).map((r: { product_id: string }) => r.product_id))];
    let productMap: Record<string, { id: string; sku: string; name: string; images: string[] | null; brand_id: string | null; company_id: string }> = {};
    if (productIds.length > 0) {
      const { data: products } = await client
        .from('products')
        .select('id, sku, name, images, brand_id, company_id')
        .in('id', productIds);
      for (const p of (products || [])) {
        productMap[p.id] = p;
      }
    }

    // 查询品牌
    const brandIds = [...new Set(Object.values(productMap).map(p => p.brand_id).filter(Boolean))] as string[];
    let brandMap: Record<string, { id: string; name: string }> = {};
    if (brandIds.length > 0) {
      const { data: brands } = await client
        .from('brands')
        .select('id, name')
        .in('id', brandIds);
      for (const b of (brands || [])) {
        brandMap[b.id] = b;
      }
    }

    // 查询公司
    const companyIdsForMap = [...new Set(Object.values(productMap).map(p => p.company_id).filter(Boolean))];
    let companyMap: Record<string, { id: string; name: string }> = {};
    if (companyIdsForMap.length > 0) {
      const { data: companies } = await client
        .from('companies')
        .select('id, name')
        .in('id', companyIdsForMap);
      for (const c of (companies || [])) {
        companyMap[c.id] = c;
      }
    }

    // 组装返回数据 + 推导 display_status + days_to_expire
    const enriched = (data || []).map((r: Record<string, unknown>) => {
      const product = productMap[r.product_id as string];
      const todayDate = new Date(today);
      let displayStatus: 'normal' | 'expired' | 'applying' = 'applying';
      let daysToExpire: number | null = null;

      if (r.status === 'applying') {
        displayStatus = 'applying';
      } else if (r.status === 'valid' && r.expires_at) {
        const expireDate = new Date(r.expires_at as string);
        daysToExpire = Math.ceil((expireDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
        displayStatus = daysToExpire < 0 ? 'expired' : 'normal';
      }

      return {
        ...r,
        product: product ? {
          ...product,
          brand: product.brand_id ? brandMap[product.brand_id] : null,
          company: companyMap[product.company_id] || null,
        } : null,
        display_status: displayStatus,
        days_to_expire: daysToExpire,
      } as CpcCertificate;
    });

    return paginate(enriched, count || 0, page, pageSize);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

// POST /api/quality/cpc — create
export async function POST(request: NextRequest) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const client = getSupabaseClient();
    const body = await request.json();

    const { product_id, color, status, expires_at, attachment_url, attachment_name, remark } = body;

    if (!product_id) return fail('请选择款式');
    if (!color) return fail('请选择颜色');
    if (!status || !['applying', 'valid'].includes(status)) return fail('状态不合法');

    if (status === 'valid') {
      if (!expires_at) return fail('正常状态必须填写过期时间');
      const today = new Date().toISOString().slice(0, 10);
      if (expires_at <= today) return fail('过期时间必须晚于今天');
    }

    // 查询产品，校验存在且 active
    const { data: product, error: prodErr } = await client
      .from('products')
      .select('id, sku, name, brand_id, company_id, status')
      .eq('id', product_id)
      .maybeSingle();
    if (prodErr) throw new Error(prodErr.message);
    if (!product) return fail('产品不存在');
    if (product.status !== 'active') return fail('产品状态不是已上架，无法添加资质');

    // 款式+颜色唯一校验
    const { data: existing } = await client
      .from('cpc_certificates')
      .select('id')
      .eq('product_id', product_id)
      .eq('color', color)
      .maybeSingle();
    if (existing) return fail('该款式+颜色已有 CPC 资质记录，请直接编辑原记录');

    const { data, error } = await client
      .from('cpc_certificates')
      .insert({
        product_id,
        color,
        status,
        expires_at: status === 'valid' ? expires_at : null,
        attachment_url: attachment_url || null,
        attachment_name: attachment_name || null,
        remark: remark || null,
        company_id: product.company_id,
        brand_id: product.brand_id,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return ok(data, '创建成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
