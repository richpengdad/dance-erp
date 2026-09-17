/**
 * 数据中台 OAuth2 授权模块
 * 负责获取、缓存、刷新中台 API 的 access_token
 * 内存级缓存，服务重启后重新获取
 */

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number; // 秒，如 7200
  expired: boolean;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number; // Unix timestamp (ms)
}

// 内存缓存 token（进程级别，服务重启后失效）
let cachedToken: CachedToken | null = null;

/**
 * 获取有效的 access_token
 * 如果缓存的 token 未过期，直接返回；否则重新获取
 * 预留 60 秒缓冲，避免边缘过期
 */
export async function getMidPlatformToken(): Promise<string> {
  const now = Date.now();

  // 检查缓存 token 是否有效（预留 60 秒缓冲）
  if (cachedToken && cachedToken.expiresAt > now + 60 * 1000) {
    return cachedToken.accessToken;
  }

  // 重新获取 token
  const baseUrl = process.env.MID_PLATFORM_URL || 'https://saas.203erp.com';
  const clientId = process.env.MID_PLATFORM_CLIENT_ID || 'daydance-wm';
  const clientSecret =
    process.env.MID_PLATFORM_CLIENT_SECRET ||
    'T7fJkL2mNpQ5vR7bTcT3wY6eUzH1kM4nO8pQ2rS5tK';

  const tokenUrl = `${baseUrl}/openapi/v1/doas/oauth/token?client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}`;

  let response: Response;
  try {
    response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new Error(`无法连接中台服务器: ${(err as Error).message}`);
  }

  if (!response.ok) {
    const status = response.status;
    if (status === 401 || status === 403) {
      throw new Error(`中台授权被拒绝 (HTTP ${status})，请检查 client_id 和 client_secret 是否正确`);
    }
    if (status === 502 || status === 503 || status === 504) {
      throw new Error(`中台服务器暂时不可用 (HTTP ${status})，请稍后重试`);
    }
    throw new Error(`中台授权接口异常: HTTP ${status} ${response.statusText}`);
  }

  const result: TokenResponse = await response.json();

  if (result.expired || !result.access_token) {
    throw new Error(`授权接口返回无效 token: ${JSON.stringify(result)}`);
  }

  // 缓存 token
  cachedToken = {
    accessToken: result.access_token,
    expiresAt: now + result.expires_in * 1000,
  };

  return result.access_token;
}

/**
 * 强制刷新 token（用于 token 失效时的手动刷新）
 */
export function clearMidPlatformToken(): void {
  cachedToken = null;
}
