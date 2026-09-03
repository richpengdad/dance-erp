import { ok } from '@/lib/api';

export async function POST() {
  // In a real app with sessions/JWT, this would clear the session/token
  // For now, just return success - the frontend will clear local state and redirect
  return ok(null, '已登出');
}
