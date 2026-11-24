import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// GET /api/temu/exceptions/[id] — 详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { id } = await params;
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('temu_exceptions')
    .select('*')
    .eq('id', id)
    .limit(1);

  if (error) return fail(`查询失败: ${error.message}`, 500);
  if (!data || data.length === 0) return fail('异常单不存在', 404);

  return ok(data[0]);
}

// PUT /api/temu/exceptions/[id] — 更新（转处理中/关闭/批示）
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { id } = await params;
  const body = await request.json();
  const client = getSupabaseClient();

  // 获取当前状态
  const { data: existing } = await client
    .from('temu_exceptions')
    .select('id, status, level')
    .eq('id', id)
    .limit(1);

  if (!existing || existing.length === 0) return fail('异常单不存在', 404);

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

  // 转处理中
  if (body.status === 'processing') {
    if (existing[0].status !== 'pending') return fail('仅待处理状态可转为处理中', 400);
    if (!body.handle_plan) return fail('处理方案必填', 400);
    updateData.status = 'processing';
    updateData.handle_plan = body.handle_plan;
  }

  // 关闭（仅 admin）
  if (body.status === 'closed') {
    if (!isAdminUser(userId)) return fail('仅管理员可关闭异常单', 403);
    if (existing[0].status === 'pending') return fail('请先转为处理中再关闭', 400);
    if (!body.handle_result) return fail('处理结果必填', 400);
    updateData.status = 'closed';
    updateData.handle_result = body.handle_result;
    updateData.closed_by = userId;
    updateData.closed_at = new Date().toISOString();
    if (body.supervisor_comment) updateData.supervisor_comment = body.supervisor_comment;
  }

  // 主管批示
  if (body.supervisor_comment !== undefined && !body.status) {
    if (!isAdminUser(userId)) return fail('仅管理员可批示', 403);
    updateData.supervisor_comment = body.supervisor_comment;
  }

  const { data, error } = await client
    .from('temu_exceptions')
    .update(updateData)
    .eq('id', id)
    .select();

  if (error) return fail(`更新失败: ${error.message}`, 500);
  return ok(data[0]);
}
