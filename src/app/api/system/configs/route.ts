import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

/**
 * 系统配置 API
 * GET  /api/system/configs          — 获取所有配置（value 脱敏）
 * POST /api/system/configs          — 更新配置项
 */

export async function GET() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('system_configs')
      .select('key, value, description, updated_at')
      .order('key');

    if (error) throw new Error(error.message);

    // 对敏感配置项脱敏：只返回是否已设置 + 前6位 + 后4位
    const masked = (data || []).map((c: { key: string; value: string | null; description: string | null; updated_at: string }) => {
      const val = c.value || '';
      if (c.key.includes('token') || c.key.includes('secret') || c.key.includes('password')) {
        if (!val) return { ...c, value: '', isSet: false };
        const maskedValue = val.length > 12
          ? `${val.slice(0, 6)}...${val.slice(-4)}`
          : '******';
        return { ...c, value: maskedValue, isSet: true };
      }
      return { ...c, isSet: !!val };
    });

    return ok(masked);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();
    const { key, value } = body as { key: string; value: string };

    if (!key) return fail('缺少 key 参数', 400);
    if (value === undefined) return fail('缺少 value 参数', 400);

    const { data: existing } = await client
      .from('system_configs')
      .select('key')
      .eq('key', key)
      .maybeSingle();

    const now = new Date().toISOString();

    if (existing) {
      const { error } = await client
        .from('system_configs')
        .update({ value, updated_at: now })
        .eq('key', key);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await client
        .from('system_configs')
        .insert({ key, value, updated_at: now });
      if (error) throw new Error(error.message);
    }

    return ok({ key, updated_at: now }, '配置已保存');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
