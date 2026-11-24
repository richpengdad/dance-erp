import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';
import { ok, fail, paginate } from '@/lib/api';
import { createTodo, createReminder } from '@/lib/todo-service';

// GET /api/temu/exceptions — 异常单列表
export async function GET(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  const level = searchParams.get('level');
  const status = searchParams.get('status');
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');

  const client = getSupabaseClient();

  // 获取 Temu 平台店铺
  const { data: temuPlatform } = await client
    .from('platforms')
    .select('id')
    .eq('code', 'temu')
    .limit(1);

  if (!temuPlatform || temuPlatform.length === 0) return paginate([], 0, page, pageSize);

  const { data: temuStores } = await client
    .from('stores')
    .select('id, name')
    .eq('platform_id', temuPlatform[0].id);

  let storeIds = (temuStores || []).map(s => s.id);
  if (!isAdminUser(userId)) {
    const userStoreIds = await getUserStoreIds(request);
    if (userStoreIds !== null) storeIds = storeIds.filter(id => userStoreIds.includes(id));
  }
  if (storeId) storeIds = storeIds.filter(id => id === storeId);
  if (storeIds.length === 0) return paginate([], 0, page, pageSize);

  let query = client
    .from('temu_exceptions')
    .select('*', { count: 'exact' })
    .in('store_id', storeIds)
    .order('created_at', { ascending: false });

  if (level) query = query.eq('level', level);
  if (status) query = query.eq('status', status);

  const offset = (page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);
  if (error) return fail(`查询失败: ${error.message}`, 500);

  const storeMap = new Map((temuStores || []).map(s => [s.id, s.name]));
  const items = (data || []).map(item => ({
    ...item,
    store_name: storeMap.get(item.store_id) || '',
  }));

  return paginate(items, count || 0, page, pageSize);
}

// POST /api/temu/exceptions — 上报异常
export async function POST(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return fail('未登录', 401);

  const body = await request.json();
  const { store_id, level, type, spv_id, amount, occurred_at, description, attachment_urls } = body;

  if (!store_id || !level || !type) return fail('店铺、等级、类型必填', 400);

  const validLevels = ['P1', 'P2', 'P3'];
  if (!validLevels.includes(level)) return fail('等级不合法', 400);

  const client = getSupabaseClient();

  // 生成异常单号
  const today = new Date();
  const dateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  const { data: todayCount } = await client
    .from('temu_exceptions')
    .select('id', { count: 'exact' })
    .like('exception_no', `EX-${dateStr}-%`);

  const seq = String((todayCount?.length || 0) + 1).padStart(3, '0');
  const exceptionNo = `EX-${dateStr}-${seq}`;

  const { data, error } = await client
    .from('temu_exceptions')
    .insert({
      exception_no: exceptionNo,
      store_id,
      level,
      type,
      spv_id: spv_id || null,
      amount: amount || null,
      occurred_at: occurred_at || null,
      description: description || null,
      attachment_urls: attachment_urls || null,
      source: 'manual',
      status: 'pending',
      created_by: userId,
    })
    .select();

  if (error) return fail(`创建失败: ${error.message}`, 500);

  // P1/P2 通知主管（admin）
  if (level === 'P1' || level === 'P2') {
    const { data: store } = await client
      .from('stores')
      .select('name')
      .eq('id', store_id)
      .limit(1);

    const storeName = store?.[0]?.name || '';
    const title = `[${level}] ${storeName} 异常: ${type}`;

    await createReminder({
      userId: 'u-admin',
      type: 'temu_exception',
      title,
      content: description || '',
      linkUrl: `/temu?tab=exceptions`,
      sourceType: 'temu_exception',
      sourceId: data[0].id,
    });

    if (level === 'P1') {
      await createTodo({
        userId: 'u-admin',
        type: 'link',
        title,
        subtitle: `异常单号: ${exceptionNo}`,
        priority: 'high',
        actionType: 'link',
        linkUrl: `/temu?tab=exceptions`,
        sourceType: 'temu_exception',
        sourceId: data[0].id,
      });
    }
  }

  return ok(data[0]);
}
