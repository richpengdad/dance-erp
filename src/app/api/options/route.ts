import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser, getUserStoreIds } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();

    // Get user info for store filtering
    const userId = getCurrentUserId(request);
    const isAdmin = isAdminUser(userId);
    const userStoreIds = await getUserStoreIds(request);

    const [companiesRes, brandsRes, platformsRes, currenciesRes, rolesRes, storesRes] = await Promise.all([
      client.from('companies').select('id, name, code, is_active').eq('is_active', true).order('name'),
      client.from('brands').select('id, name, company_id, is_active').eq('is_active', true).order('name'),
      client.from('platforms').select('id, name, code, is_active').eq('is_active', true).order('sort_order'),
      client.from('currencies').select('id, code, name, symbol, is_active').eq('is_active', true).order('sort_order'),
      client.from('roles').select('id, name, code, is_active').eq('is_active', true).order('name'),
      client.from('stores').select('id, name, company_id, status, currency, jst_shop_id, link_mode, jst_synced_at, company:companies(id, name, code)').order('name'),
    ]);

    if (companiesRes.error) throw new Error(companiesRes.error.message);
    if (brandsRes.error) throw new Error(brandsRes.error.message);
    if (platformsRes.error) throw new Error(platformsRes.error.message);
    if (currenciesRes.error) throw new Error(currenciesRes.error.message);
    if (rolesRes.error) throw new Error(rolesRes.error.message);
    if (storesRes.error) throw new Error(storesRes.error.message);

    // Filter stores by user permissions: admin sees all, non-admin sees only assigned stores
    let stores = storesRes.data || [];
    if (!isAdmin && userStoreIds !== null) {
      stores = stores.filter((s: { id: string }) => userStoreIds.includes(s.id));
    }

    return ok({
      companies: companiesRes.data || [],
      brands: brandsRes.data || [],
      platforms: platformsRes.data || [],
      currencies: currenciesRes.data || [],
      roles: rolesRes.data || [],
      stores,
    });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
