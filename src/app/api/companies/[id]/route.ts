import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getPresignedUrl } from '@/lib/storage';
import { ok, fail } from '@/lib/api';
import type { Company } from '@/lib/types';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data, error } = await client.from('companies').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail('公司不存在', 404);

    const company = data as Company;
    // Generate presigned URL for business license if exists
    if (company.business_license) {
      company.business_license_url = await getPresignedUrl(company.business_license);
    }

    return ok(company);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updateData.name = body.name;
    if (body.code !== undefined) updateData.code = body.code;
    if (body.legal_name !== undefined) updateData.legal_name = body.legal_name;
    if (body.tax_id !== undefined) updateData.tax_id = body.tax_id;
    if (body.business_license !== undefined) updateData.business_license = body.business_license;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;
    if (body.remark !== undefined) updateData.remark = body.remark;

    const { data, error } = await client.from('companies').update(updateData).eq('id', id).select();
    if (error) {
      if (error.code === '23505') return fail('公司编码已存在');
      throw new Error(error.message);
    }
    if (!data?.length) return fail('公司不存在', 404);

    return ok(data[0] as Company, '更新成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();

    if (body.is_active === undefined) return fail('缺少 is_active 字段');

    const { data, error } = await client.from('companies').update({ is_active: body.is_active, updated_at: new Date().toISOString() }).eq('id', id).select();
    if (error) throw new Error(error.message);
    if (!data?.length) return fail('公司不存在', 404);

    return ok(data[0] as Company, body.is_active ? '已启用' : '已停用');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    // Cascade delete related records (no FK constraints, manual cleanup)
    await client.from('store_products').delete().in('store_id',
      (await client.from('stores').select('id').eq('company_id', id)).data?.map((s: { id: string }) => s.id) || []);
    await client.from('stores').delete().eq('company_id', id);
    await client.from('products').delete().eq('company_id', id);
    await client.from('brands').delete().eq('company_id', id);
    await client.from('pricing_rules').delete().eq('company_id', id);
    await client.from('materials').delete().eq('company_id', id);
    await client.from('role_menus').delete().in('role_id',
      (await client.from('roles').select('id').eq('company_id', id)).data?.map((r: { id: string }) => r.id) || []);
    await client.from('roles').delete().eq('company_id', id);
    await client.from('user_companies').delete().eq('company_id', id);
    await client.from('sys_users').update({ default_company_id: null }).eq('default_company_id', id);

    const { error } = await client.from('companies').delete().eq('id', id);
    if (error) throw new Error(error.message);

    return ok(null, '删除成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
