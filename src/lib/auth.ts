import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * Get current user ID from cookie.
 * Returns null if not logged in.
 */
export function getCurrentUserId(request: NextRequest): string | null {
  // Primary: cookie-based session identity
  const cookieUserId = request.cookies.get('erp_user_id')?.value;
  if (cookieUserId) return cookieUserId;

  // Fallback: x-user-id header (for environments where cookie isn't sent)
  const headerUserId = request.headers.get('x-user-id');
  if (headerUserId) return headerUserId;

  return null;
}

/**
 * Check if user is admin (bypasses store-level permissions)
 */
export function isAdminUser(userId: string | null): boolean {
  return userId === 'u-admin';
}

/**
 * Get store IDs that the user has access to.
 * Returns null for admin (means all stores).
 * Returns empty array if user has no stores assigned.
 * On database error, returns null (all stores) as fallback to avoid blocking.
 */
export async function getUserStoreIds(request: NextRequest): Promise<string[] | null> {
  const userId = getCurrentUserId(request);
  if (!userId) return [];

  // Admin can access all stores
  if (isAdminUser(userId)) return null;

  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('user_stores')
      .select('store_id')
      .eq('user_id', userId);

    if (error) {
      // On DB error, fall back to all stores to avoid blocking the user
      return null;
    }
    return (data || []).map((r: { store_id: string }) => r.store_id);
  } catch {
    // On exception, fall back to all stores
    return null;
  }
}

/**
 * Verify that the user has access to a specific store.
 * Throws an error if the user doesn't have access.
 */
export async function requireStoreAccess(request: NextRequest, storeId: string): Promise<void> {
  const userId = getCurrentUserId(request);
  if (!userId) throw new Error('未登录');

  // Admin can access all stores
  if (isAdminUser(userId)) return;

  const client = getSupabaseClient();
  const { data, error } = await client
    .from('user_stores')
    .select('store_id')
    .eq('user_id', userId)
    .eq('store_id', storeId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('无权操作此店铺的数据');
}

/**
 * Get current user info (for display purposes).
 */
export async function getCurrentUser(request: NextRequest) {
  const userId = getCurrentUserId(request);
  if (!userId) return null;

  const client = getSupabaseClient();
  const { data, error } = await client
    .from('sys_users')
    .select('id, username, display_name, email')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}
