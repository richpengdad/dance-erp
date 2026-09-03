import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { successResponse, errorResponse } from '@/lib/api';

export async function GET() {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('sys_users')
      .select(`
        id, username, email, phone, display_name,
        default_company_id,
        is_active, last_login_at, created_at, updated_at,
        user_companies (
          company_id, is_default,
          companies ( id, code, name )
        )
      `)
      .eq('id', 'u-admin')
      .single();

    if (error) throw error;
    if (!data) return errorResponse('用户不存在', 404);

    return successResponse(data);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '获取用户信息失败';
    return errorResponse(msg);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { display_name, email, phone } = body;

    if (!display_name && !email && !phone) {
      return errorResponse('请至少提供一项要修改的字段', 400);
    }

    const supabase = getSupabaseClient();
    const updateData: Record<string, string> = {};
    if (display_name !== undefined) updateData.display_name = display_name;
    if (email !== undefined) updateData.email = email;
    if (phone !== undefined) updateData.phone = phone;

    const { data, error } = await supabase
      .from('sys_users')
      .update(updateData)
      .eq('id', 'u-admin')
      .select('id, username, email, phone, display_name, updated_at')
      .single();

    if (error) throw error;

    return successResponse(data, '个人信息更新成功');
  } catch (e) {
    const msg = e instanceof Error ? e.message : '更新用户信息失败';
    return errorResponse(msg);
  }
}
