import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId } from '@/lib/auth';
import { ok, fail } from '@/lib/api';

// B10: Whitelist of tables allowed for flow updates
const FLOW_ALLOWED_TABLES = new Set([
  'fba_shipments',
  'store_products',
  'shop_product_variants',
  'products',
  'stores',
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = getCurrentUserId(request);
    if (!userId) return fail('未登录', 401);

    const { id } = await params;
    const client = getSupabaseClient();

    // 获取待办
    const { data: todo, error: todoErr } = await client
      .from('todos')
      .select('*')
      .eq('id', id)
      .single();
    if (todoErr) throw todoErr;
    if (!todo) return fail('待办不存在', 404);
    if (todo.status !== 'pending') return fail('待办已完成或已关闭');

    // 权限
    const isAdmin = userId === 'u-admin';
    if (!isAdmin && todo.user_id !== userId) {
      return fail('无权操作', 403);
    }

    const body = await request.json().catch(() => ({}));
    const actionData = (body as { action_data?: Record<string, unknown>; form_data?: Record<string, unknown> }).action_data
      || (body as { form_data?: Record<string, unknown> }).form_data
      || {};

    // form 类型：校验必填字段
    if (todo.action_type === 'form' && todo.form_fields) {
      const fields = (todo.form_fields as { fields: Array<{ name: string; required: boolean }> }).fields || [];
      for (const field of fields) {
        if (field.required) {
          const val = actionData[field.name];
          if (val === undefined || val === null || val === '') {
            return fail(`字段「${field.name}」不能为空`);
          }
        }
      }
    }

    // 业务流转（context.flow 存在时）
    const ctx = (todo.context as Record<string, unknown> | null) || {};
    const flow = (ctx.flow as { table: string; id_key: string; set: Record<string, unknown> } | null) || null;
    if (flow && flow.table && flow.id_key) {
      // B10: Only allow whitelisted tables
      if (!FLOW_ALLOWED_TABLES.has(flow.table)) {
        return fail(`不允许的业务流转表: ${flow.table}`, 403);
      }
      const bizId = String(ctx[flow.id_key] || '');
      if (bizId && flow.set) {
        const { error: flowErr } = await client
          .from(flow.table)
          .update(flow.set)
          .eq('id', bizId);
        if (flowErr) throw flowErr;
      }
    }

    // 更新待办
    const now = new Date().toISOString();
    const { data: updated, error: updateErr } = await client
      .from('todos')
      .update({
        status: 'completed',
        action_result: actionData,
        completed_by: userId,
        completed_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok(updated, '待办已完成');
  } catch (e) {
    const msg = (e as { message?: string })?.message || '完成待办失败';
    return fail(msg);
  }
}
