import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail, paginate } from '@/lib/api';

// GET /api/package-boxes — list package boxes with search/filter
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const brandId = searchParams.get('brandId') || '';
    const companyId = searchParams.get('companyId') || '';
    const activeOnly = searchParams.get('active') === 'true';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '50');

    let query = client
      .from('package_boxes')
      .select('id, name, length_cm, width_cm, height_cm, weight_kg, brand_id, company_id, is_active, remark, created_at, updated_at', { count: 'exact' });

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }
    if (brandId) {
      if (brandId === 'none') {
        query = query.is('brand_id', null);
      } else {
        query = query.eq('brand_id', brandId);
      }
    }
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    if (activeOnly) {
      query = query.eq('is_active', true);
    }

    query = query.order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    // Fetch brand names separately (avoid PostgREST schema cache issues with nested selects)
    const brandIds = [...new Set((data || []).map((r: { brand_id: string | null }) => r.brand_id).filter(Boolean))] as string[];
    let brandMap: Record<string, string> = {};
    if (brandIds.length > 0) {
      const { data: brandData } = await client
        .from('brands')
        .select('id, name')
        .in('id', brandIds);
      if (brandData) {
        brandMap = Object.fromEntries(brandData.map((b: { id: string; name: string }) => [b.id, b.name]));
      }
    }
    const items = (data || []).map((r: Record<string, unknown>) => ({
      ...r,
      brand: r.brand_id ? { id: r.brand_id, name: brandMap[r.brand_id as string] || 'N/A' } : null,
    }));

    return paginate(items, count || 0, page, pageSize);
  } catch (e) {
    return fail((e as Error).message);
  }
}

// POST /api/package-boxes — create a package box
export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { name, length_cm, width_cm, height_cm, weight_kg, brand_id, company_id, remark } = body;
    if (!name || !name.trim()) return fail('包装盒名称不能为空');
    if (!company_id) return fail('公司主体不能为空');

    const { data, error } = await client
      .from('package_boxes')
      .insert({
        name: name.trim(),
        length_cm: length_cm ? parseFloat(length_cm) : null,
        width_cm: width_cm ? parseFloat(width_cm) : null,
        height_cm: height_cm ? parseFloat(height_cm) : null,
        weight_kg: weight_kg ? parseFloat(weight_kg) : null,
        brand_id: brand_id || null,
        company_id,
        remark: remark || null,
      })
      .select('id, name, length_cm, width_cm, height_cm, weight_kg, brand_id, company_id, is_active, remark, created_at, updated_at')
      .single();

    if (error) throw new Error(error.message);

    // Fetch brand name separately
    let brandInfo: { id: string; name: string } | null = null;
    if (data.brand_id) {
      const { data: brandData } = await client
        .from('brands')
        .select('id, name')
        .eq('id', data.brand_id)
        .single();
      if (brandData) brandInfo = { id: brandData.id, name: brandData.name };
    }

    return ok({ ...data, brand: brandInfo }, '包装盒创建成功');
  } catch (e) {
    return fail((e as Error).message);
  }
}
