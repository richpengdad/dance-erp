import { getSupabaseClient } from '@/storage/database/supabase-client';

interface CreateTodoParams {
  userId: string;
  type: string;
  title: string;
  subtitle?: string;
  priority?: 'high' | 'medium' | 'low';
  actionType: 'confirm' | 'link' | 'form';
  linkUrl?: string;
  formFields?: Record<string, unknown>;
  context?: Record<string, unknown>;
  sourceType?: string;
  sourceId?: string;
  dueAt?: string;
}

interface CreateReminderParams {
  userId: string;
  type: string;
  title: string;
  content?: string;
  linkUrl?: string;
  sourceType?: string;
  sourceId?: string;
}

/**
 * 创建待办；同一 source_type+source_id+type 已存在 pending 记录时跳过（幂等）
 */
export async function createTodo(params: CreateTodoParams): Promise<void> {
  const client = getSupabaseClient();

  // 幂等检查：同一来源+用户已有 pending 待办则跳过
  if (params.sourceType && params.sourceId) {
    const { data: existing } = await client
      .from('todos')
      .select('id')
      .eq('source_type', params.sourceType)
      .eq('source_id', params.sourceId)
      .eq('type', params.type)
      .eq('user_id', params.userId)
      .eq('status', 'pending')
      .limit(1);
    if (existing && existing.length > 0) return;
  }

  const { error } = await client.from('todos').insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    subtitle: params.subtitle || null,
    priority: params.priority || 'medium',
    status: 'pending',
    action_type: params.actionType,
    link_url: params.linkUrl || null,
    form_fields: params.formFields || null,
    context: params.context || null,
    due_at: params.dueAt || null,
    source_type: params.sourceType || null,
    source_id: params.sourceId || null,
  });
  if (error) throw error;
}

/**
 * 完成来源业务的全部关联待办（在业务动作发生时自动调用）
 */
export async function completeTodosBySource(
  sourceType: string,
  sourceId: string,
  operatorId: string
): Promise<void> {
  const client = getSupabaseClient();
  const now = new Date().toISOString();
  const { error } = await client
    .from('todos')
    .update({
      status: 'completed',
      completed_by: operatorId,
      completed_at: now,
      updated_at: now,
    })
    .eq('source_type', sourceType)
    .eq('source_id', sourceId)
    .eq('status', 'pending');
  if (error) throw error;
}

/**
 * 创建提醒；同一 source_type+source_id+type 的未读提醒去重
 */
export async function createReminder(params: CreateReminderParams): Promise<void> {
  const client = getSupabaseClient();

  // 去重检查（含 user_id）
  if (params.sourceType && params.sourceId) {
    const { data: existing } = await client
      .from('reminders')
      .select('id')
      .eq('source_type', params.sourceType)
      .eq('source_id', params.sourceId)
      .eq('type', params.type)
      .eq('user_id', params.userId)
      .eq('is_read', false)
      .limit(1);
    if (existing && existing.length > 0) return;
  }

  const { error } = await client.from('reminders').insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    content: params.content || null,
    link_url: params.linkUrl || null,
    source_type: params.sourceType || null,
    source_id: params.sourceId || null,
  });
  if (error) throw error;
}
