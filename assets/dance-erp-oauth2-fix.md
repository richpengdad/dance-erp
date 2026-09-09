# DanceCross ERP 数据中台 OAuth2 授权接入需求文档

> **⚠️ 重要提示**
> - 测试环境已增加 OAuth2 授权认证
> - 正式环境上线前需替换为正式环境的 client_id 和 client_secret
> - 技术栈：Next.js 15 App Router + TypeScript + Supabase

---

## 一、授权接口规范

### 1.1 获取 Access Token

| 项目 | 值 |
|------|-----|
| **请求方式** | POST |
| **URL** | `http://120.24.111.67:8001/openapi/v1/doas/oauth/token` |
| **Query 参数** | `client_id=daydance-wm&client_secret=T7fJkL2mNpQ5vR7bTcT3wY6eUzH1kM4nO8pQ2rS5tK` |
| **Content-Type** | none（参数在 URL Query 中）|

**请求示例：**
```
POST http://120.24.111.67:8001/openapi/v1/doas/oauth/token?client_id=daydance-wm&client_secret=T7fJkL2mNpQ5vR7bTcT3wY6eUzH1kM4nO8pQ2rS5tK
```

**响应示例：**
```json
{
  "expired": false,
  "access_token": "eyJhbGciOiJIUzI1NiJ9...",
  "token_type": "Bearer",
  "expires_in": 7200
}
```

### 1.2 使用 Token 调用产品列表

| 项目 | 值 |
|------|-----|
| **请求方式** | POST |
| **URL** | `http://120.24.111.67:8001/openapi/v1/doas/product/page` |
| **Header** | `Authorization: Bearer {access_token}` |
| **Content-Type** | `application/json` |

---

## 二、环境变量配置

更新 `.env` 和 `.env.example`：

```env
# 数据库
COZE_SUPABASE_URL=your_supabase_url
COZE_SUPABASE_ANON_KEY=your_anon_key
COZE_SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# 中台 API（测试环境）
MID_PLATFORM_URL=http://120.24.111.67:8001
MID_PLATFORM_CLIENT_ID=daydance-wm
MID_PLATFORM_CLIENT_SECRET=T7fJkL2mNpQ5vR7bTcT3wY6eUzH1kM4nO8pQ2rS5tK

# 中台 API（正式环境，上线前启用）
# MID_PLATFORM_URL=https://正式环境域名.com
# MID_PLATFORM_CLIENT_ID=正式环境client_id
# MID_PLATFORM_CLIENT_SECRET=正式环境client_secret
```

---

## 三、新增授权服务模块

### 3.1 新建文件 `src/lib/mid-platform-auth.ts`

```typescript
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
 */
export async function getMidPlatformToken(): Promise<string> {
  const now = Date.now();

  // 检查缓存 token 是否有效（预留 60 秒缓冲，避免边缘过期）
  if (cachedToken && cachedToken.expiresAt > now + 60 * 1000) {
    return cachedToken.accessToken;
  }

  // 重新获取 token
  const baseUrl = process.env.MID_PLATFORM_URL || 'http://120.24.111.67:8001';
  const clientId = process.env.MID_PLATFORM_CLIENT_ID || 'daydance-wm';
  const clientSecret = process.env.MID_PLATFORM_CLIENT_SECRET || 'T7fJkL2mNpQ5vR7bTcT3wY6eUzH1kM4nO8pQ2rS5tK';

  const tokenUrl = `${baseUrl}/openapi/v1/doas/oauth/token?client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}`;

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`授权接口请求失败: ${response.status} ${response.statusText}`);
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
```

---

## 四、修改产品同步 API

### 4.1 文件 `src/app/api/products/sync/route.ts`

**修改点 1：导入授权模块**

```typescript
import { getMidPlatformToken, clearMidPlatformToken } from '@/lib/mid-platform-auth';
```

**修改点 2：抽取带授权的 API 请求函数**

```typescript
/**
 * 调用中台产品列表接口（自动处理授权和 401 重试）
 */
async function fetchProductPage(
  requestBody: Record<string, unknown>,
  retryCount = 0
): Promise<any> {
  const baseUrl = process.env.MID_PLATFORM_URL || 'http://120.24.111.67:8001';
  const apiPath = '/openapi/v1/doas/product/page';

  const accessToken = await getMidPlatformToken();

  const response = await fetch(`${baseUrl}${apiPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify(requestBody),
  });

  // 处理 401 授权失效，清除缓存后重试一次
  if (response.status === 401 && retryCount < 1) {
    clearMidPlatformToken();
    return fetchProductPage(requestBody, retryCount + 1);
  }

  if (!response.ok) {
    throw new Error(`中台接口返回 ${response.status}: ${response.statusText}`);
  }

  const result = await response.json();
  if (!result.success || result.code !== 0) {
    throw new Error(`中台接口错误: ${result.message}`);
  }

  return result.data;
}
```

**修改点 3：同步循环中使用新函数**

```typescript
// 在 syncProducts 函数中，替换原来的 fetch 调用
while (hasMore) {
  const requestBody: Record<string, unknown> = {
    currPage: String(currPage),
    pageSize: String(pageSize),
  };

  if (syncType === 'INCREMENTAL' && lastSyncTime) {
    requestBody.modifiedBegin = lastSyncTime;
    requestBody.modifiedEnd = formatDateToString(new Date());
  }

  // 使用带授权的封装函数
  const data = await fetchProductPage(requestBody);
  const { list, hasNext, totalCount } = data;

  for (const item of list) {
    try {
      await upsertProduct(client, item, companyId);
      totalSynced++;
    } catch (err) {
      console.error(`同步产品失败 ${item.productId}:`, err);
      totalFailed++;
    }
  }

  hasMore = hasNext;
  currPage++;

  if (currPage > 100) break;
}
```

### 4.2 授权失败时的错误处理

在同步 API 的入口增加授权错误捕获：

```typescript
export async function POST(request: NextRequest) {
  try {
    // 先测试授权是否可用
    await getMidPlatformToken();
  } catch (err) {
    return fail(
      `中台授权失败: ${(err as Error).message}。请检查 MID_PLATFORM_CLIENT_ID 和 MID_PLATFORM_CLIENT_SECRET 配置是否正确。`,
      401
    );
  }

  // ... 原有同步逻辑
}
```

---

## 五、错误处理增强

### 5.1 同步日志记录授权错误

如果授权失败，同步日志记录：
- `status`: `failed`
- `message`: `授权失败: {错误信息}`
- `fail_count`: 1
- `success_count`: 0

### 5.2 前端提示

同步弹窗中，如果返回 401 错误，提示：
> "中台授权失败，请检查系统设置中的中台 API 配置（client_id 和 client_secret）是否正确。"

---

## 六、上线替换检查清单

- [ ] `.env` 文件：`MID_PLATFORM_URL` 改为正式环境地址
- [ ] `.env` 文件：`MID_PLATFORM_CLIENT_ID` 改为正式环境 client_id
- [ ] `.env` 文件：`MID_PLATFORM_CLIENT_SECRET` 改为正式环境 client_secret
- [ ] 测试：用正式环境授权信息测试一次 token 获取
- [ ] 测试：用正式环境 token 测试一次产品列表查询
- [ ] 验证：确认内存缓存机制正常工作（2小时内不重复请求授权接口）

---

## 七、开发顺序

1. **创建 `src/lib/mid-platform-auth.ts`** — 授权服务模块
2. **修改 `src/app/api/products/sync/route.ts`** — 接入授权 + 修改请求逻辑
3. **更新 `.env.example`** — 增加新的环境变量模板
4. **测试同步功能** — 验证授权流程正常

---

## 八、明确不做

- [ ] 不做 Redis 持久化缓存 token（内存缓存足够，服务重启后重新获取即可）
- [ ] 不做多租户级别的 token 隔离（当前只有一个中台源）
- [ ] 不做 token 刷新定时任务（按需获取 + 缓存即可）

---

*文档生成时间：2026-09-09*
*版本：v1.0*
