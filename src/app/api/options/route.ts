import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import { getCurrentUserId, isAdminUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();

    // Determine user's store permissions (best-effort, never block the entire API)
    const userId = getCurrentUserId(request);
    const isAdmin = isAdminUser(userId);
    let userStoreIds: string[] | null = null; // null = admin (all stores)
    if (!isAdmin) {
      if (userId) {
        try {
          const { data: usData, error: usErr } = await client
            .from('user_stores')
            .select('store_id')
            .eq('user_id', userId);
          if (!usErr && usData) {
            userStoreIds = usData.map((r: { store_id: string }) => r.store_id);
          }
        } catch {
          // If user_stores query fails, fall back to showing all stores
        }
      } else {
        // Not logged in - will be filtered to empty, but other data still returned
        userStoreIds = [];
      }
    }

    // Query basic options in parallel (non-nested, PostgREST-safe)
    const [companiesRes, brandsRes, platformsRes, currenciesRes, rolesRes] = await Promise.all([
      client.from('companies').select('id, name, code, is_active').eq('is_active', true).order('name'),
      client.from('brands').select('id, name, company_id, is_active').eq('is_active', true).order('name'),
      client.from('platforms').select('id, name, code, is_active').eq('is_active', true).order('sort_order'),
      client.from('currencies').select('id, code, name, symbol, is_active').eq('is_active', true).order('sort_order'),
      client.from('roles').select('id, name, code, is_active').eq('is_active', true).order('name'),
    ]);

    // Stores query: try with nested company relation first, fall back to flat query
    // (PostgREST may not support nested selects in some configurations)
    let stores: any[] = [];
    const storesNestedRes = await client
      .from('stores')
      .select('id, name, company_id, status, currency, jst_shop_id, link_mode, jst_synced_at, company:companies(id, name, code)')
      .order('name');

    if (storesNestedRes.error) {
      // Fallback: query without nested relation
      const storesFlatRes = await client
        .from('stores')
        .select('id, name, company_id, status, currency, jst_shop_id, link_mode, jst_synced_at')
        .order('name');
      if (!storesFlatRes.error) {
        stores = storesFlatRes.data || [];
        // Enrich with company names from companiesRes
        const companyMap: Record<string, { id: string; name: string; code: string }> = {};
        for (const c of (companiesRes.data || [])) {
          companyMap[c.id] = c;
        }
        stores = stores.map((s: any) => ({
          ...s,
          company: companyMap[s.company_id] || null,
        }));
      }
    } else {
      stores = storesNestedRes.data || [];
    }

    // Filter stores by user permissions: admin sees all, non-admin sees only assigned stores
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
