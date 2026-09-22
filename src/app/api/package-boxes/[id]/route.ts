import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

// GET /api/package-boxes/[id] — get a single package box
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client
      .from('package_boxes')
      .select('id, name, length_cm, width_cm, height_cm, weight_kg, brand_id, company_id, is_active, remark, created_at, updated_at')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return fail('包装盒不存在', 404);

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

    return ok({ ...data, brand: brandInfo });
  } catch (e) {
    return fail((e as Error).message);
  }
}

// PUT /api/package-boxes/[id] — update a package box
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const { name, length_cm, width_cm, height_cm, weight_kg, brand_id, is_active, remark } = body;

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (name !== undefined) updateData.name = String(name).trim();
    if (length_cm !== undefined) updateData.length_cm = length_cm ? parseFloat(length_cm) : null;
    if (width_cm !== undefined) updateData.width_cm = width_cm ? parseFloat(width_cm) : null;
    if (height_cm !== undefined) updateData.height_cm = height_cm ? parseFloat(height_cm) : null;
    if (weight_kg !== undefined) updateData.weight_kg = weight_kg ? parseFloat(weight_kg) : null;
    if (brand_id !== undefined) updateData.brand_id = brand_id || null;
    if (is_active !== undefined) updateData.is_active = is_active;
    if (remark !== undefined) updateData.remark = remark || null;

    const { data, error } = await client
      .from('package_boxes')
      .update(updateData)
      .eq('id', id)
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

    return ok({ ...data, brand: brandInfo }, '包装盒更新成功');
  } catch (e) {
    return fail((e as Error).message);
  }
}

// DELETE /api/package-boxes/[id] — delete a package box
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Check if any store products are using this package box
    const { count } = await client
      .from('store_products')
      .select('id', { count: 'exact', head: true })
      .eq('package_box_id', id);

    if (count && count > 0) {
      return fail(`该包装盒正在被 ${count} 个店铺产品使用，无法删除`);
    }

    const { error } = await client
      .from('package_boxes')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);

    return ok(null, '包装盒已删除');
  } catch (e) {
    return fail((e as Error).message);
  }
}
