# DanceCross ERP 产品管理模块修复需求文档

> **⚠️ 重要提示**
> - 本需求基于现有代码进行修复和优化
> - 数据中台使用**测试环境**，上线前必须替换为正式环境配置
> - 技术栈：Next.js 15 App Router + TypeScript + Drizzle ORM + Supabase（PostgREST）

---

## 一、角色设定

你是 DanceCross ERP 的全栈开发工程师，使用 Next.js 15 App Router + TypeScript + Drizzle ORM + Supabase（PostgREST）。

当前任务：修复产品管理模块，改为只读模式，接入数据中台 API，并优化店铺产品管理。

---

## 二、数据中台 API 配置

### 2.1 测试环境配置（当前使用）

```typescript
// 建议从环境变量读取，默认值指向测试环境
const MID_PLATFORM_BASE_URL = process.env.MID_PLATFORM_URL || 'http://120.24.111.67:8001';
const MID_PLATFORM_API_PATH = '/openapi/v1/doas/product/page';
```

**`.env` 环境变量配置：**
```env
# 测试环境（开发/测试阶段使用）
MID_PLATFORM_URL=http://120.24.111.67:8001

# 正式环境（上线前切换）
# MID_PLATFORM_URL=https://正式环境域名.com
# MID_PLATFORM_AUTH_KEY=your_auth_key_here
```

> ⚠️ **上线替换清单**
> 1. 将 `.env` 中的 `MID_PLATFORM_URL` 改为正式环境地址
> 2. 配置 `MID_PLATFORM_AUTH_KEY`（正式环境需要授权）
> 3. 在同步代码中开启授权 Header 的注释部分

### 2.2 API 规范

| 项目 | 值 |
|------|-----|
| **请求方式** | POST |
| **Content-Type** | `application/json` |
| **完整 URL** | `http://120.24.111.67:8001/openapi/v1/doas/product/page` |
| **认证方式** | 测试环境无需认证；正式环境需增加授权 Header（预留配置） |

**请求 Body 参数：**

```json
{
  "currPage": "1",                          // 当前页，string，默认 "1"
  "pageSize": "50",                         // 每页数量，string，默认 "50"
  "modifiedBegin": "2026-01-01 00:00:00",  // 编辑时间-开始（含），格式 yyyy-MM-dd HH:mm:ss，用于增量同步
  "modifiedEnd": "2026-04-01 00:00:00",    // 编辑时间-结束（含），格式 yyyy-MM-dd HH:mm:ss
  "spu": null,                              // 款式编码，精确匹配（与编辑时间不能同时为空）
  "nameLike": null,                         // 产品名称模糊查询（与编辑时间不能同时为空）
  "name": null                              // 产品名称精确查询（与编辑时间不能同时为空）
}
```

> **注意：** `currPage` 和 `pageSize` 是 **string 类型**，不是 number。

**响应结构：**

```json
{
  "code": 0,
  "message": "success",
  "success": true,
  "data": {
    "currPage": "1",
    "pageSize": "50",
    "totalCount": "1",
    "totalPage": "1",
    "hasNext": false,
    "list": [
      {
        "productId": "30840",
        "productName": "A锦纶拼网雪纺裙短袖",
        "mainImageList": ["https://oss.scm321.com/..."],
        "labelImageList": [],
        "qcImageList": [],
        "labelList": ["领猫推送"],
        "spuList": ["ALTEY26038"],
        "category": "连体服",
        "styleList": ["短袖"],
        "brand": "艾舞戈",
        "attribute": 0,
        "attributeName": "成品",
        "origin": 0,
        "originName": "自研",
        "supplier": null,
        "saleSeason": "春夏款",
        "saleBand": "夏一波",
        "weight": null,
        "designer": null,
        "patternMaker": null,
        "sampleUser": null,
        "smCode": null,
        "colorList": ["黑色","芭蕾粉","奶昔黄"],
        "sizeList": ["110","120","130","140","150","160","170"],
        "listingDate": "2026-03-01",
        "createTime": "2026-03-17 03:00:03",
        "modifiedTime": "2026-03-17 03:00:03",
        "createUserName": "系统",
        "status": 2,
        "skuList": [
          { "sku": "A26038Y41", "color": "奶昔黄", "size": "110", "status": 1 }
        ]
      }
    ]
  }
}
```

### 2.3 字段映射（中台 → 本地数据库）

| 中台字段 | 本地字段 | 处理逻辑 |
|---------|---------|---------|
| `productId` | `mid_platform_id` | 中台产品唯一ID |
| `productName` | `name` | 产品名称 |
| `spuList[0]` | `sku` | 取第一个SPU作为SKU；如果为空则用 productId |
| `category` | `category` | 品类 |
| `brand` | `brand_id` 或字符串 | 品牌名称。如果本地 brands 表有匹配名称，关联 brand_id；否则存字符串到 attributes |
| `mainImageList` | `images` | 图片URL数组（JSONB）|
| `colorList` | `attributes.colorList` | 颜色列表 |
| `sizeList` | `attributes.sizeList` | 尺码列表 |
| `styleList` | `attributes.styleList` | 款式列表 |
| `saleSeason` | `attributes.saleSeason` | 销售季节 |
| `saleBand` | `attributes.saleBand` | 销售波段 |
| `listingDate` | `attributes.listingDate` | 上市日期 |
| `weight` | `attributes.weight` | 重量 |
| `status` | `externalStatus` | 中台状态原值 |
| `createTime` | — | 记录但不映射到本地字段 |
| `modifiedTime` | — | 用于增量同步判断 |
| `skuList` | `ProductVariant` | 规格数组 |
| `skuList[].sku` | `ProductVariant.sku` | 规格SKU |
| `skuList[].color` | `ProductVariant.attributes.color` | 规格颜色 |
| `skuList[].size` | `ProductVariant.attributes.size` | 规格尺码 |
| `skuList[].status` | `ProductVariant.externalStatus` | 规格状态 |

---

## 三、数据库层调整

### 3.1 删除库存字段

在 `src/storage/database/shared/schema.ts` 的 `store_products` 表中，**删除以下字段：**

```typescript
// 删除这一行
stock_qty: integer("stock_qty").default(0),
```

### 3.2 新增同步日志表

在 schema.ts 中新增：

```typescript
export const syncLogs = pgTable("sync_logs", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  sync_type: varchar("sync_type", { length: 20 }).notNull(), // 'FULL' | 'INCREMENTAL'
  target_table: varchar("target_table", { length: 50 }).default("products"),
  company_id: varchar("company_id", { length: 36 }),
  total_count: integer("total_count").default(0),
  success_count: integer("success_count").default(0),
  fail_count: integer("fail_count").default(0),
  status: varchar("status", { length: 20 }).default("success"), // 'success' | 'partial' | 'failed'
  message: text("message"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
```

### 3.3 生成迁移文件

生成 Drizzle migration SQL，包含：
1. `ALTER TABLE store_products DROP COLUMN stock_qty;`
2. `CREATE TABLE sync_logs (...)`

---

## 四、产品同步 API 重构

文件：`src/app/api/products/sync/route.ts`

### 4.1 全量同步逻辑

```typescript
const MID_PLATFORM_BASE_URL = process.env.MID_PLATFORM_URL || 'http://120.24.111.67:8001';
const MID_PLATFORM_API_PATH = '/openapi/v1/doas/product/page';

async function syncProducts(companyId: string, syncType: 'FULL' | 'INCREMENTAL') {
  const client = getSupabaseClient();

  let lastSyncTime: string | null = null;
  if (syncType === 'INCREMENTAL') {
    // 查询该 company 下最新的 sync_at
    const { data } = await client.from('products')
      .select('sync_at')
      .eq('company_id', companyId)
      .order('sync_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    lastSyncTime = data?.sync_at ? formatDateToString(data.sync_at) : null;
  }

  let currPage = 1;
  const pageSize = 50;
  let totalSynced = 0;
  let totalFailed = 0;
  let hasMore = true;

  while (hasMore) {
    const requestBody: Record<string, unknown> = {
      currPage: String(currPage),
      pageSize: String(pageSize),
    };

    if (syncType === 'INCREMENTAL' && lastSyncTime) {
      requestBody.modifiedBegin = lastSyncTime;
      requestBody.modifiedEnd = formatDateToString(new Date());
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    // ⚠️ 正式环境授权（上线前开启）
    // const authKey = process.env.MID_PLATFORM_AUTH_KEY;
    // if (authKey) {
    //   headers['Authorization'] = `Bearer ${authKey}`;
    //   // 或根据正式环境要求调整 Header 名称
    // }

    const response = await fetch(`${MID_PLATFORM_BASE_URL}${MID_PLATFORM_API_PATH}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`中台接口返回 ${response.status}`);
    }

    const result = await response.json();
    if (!result.success || result.code !== 0) {
      throw new Error(`中台接口错误: ${result.message}`);
    }

    const { list, hasNext, totalCount } = result.data;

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

    // 安全限制：最多同步 100 页（5000 条）
    if (currPage > 100) break;
  }

  // 记录同步日志
  await client.from('sync_logs').insert({
    sync_type: syncType,
    company_id: companyId,
    total_count: totalSynced + totalFailed,
    success_count: totalSynced,
    fail_count: totalFailed,
    status: totalFailed > 0 ? (totalSynced > 0 ? 'partial' : 'failed') : 'success',
    message: `同步完成，成功 ${totalSynced} 条，失败 ${totalFailed} 条`,
  });

  return { synced: totalSynced, failed: totalFailed };
}

// 单产品 upsert
async function upsertProduct(client: any, item: any, companyId: string) {
  const sku = item.spuList?.[0] || String(item.productId);

  // 尝试匹配本地品牌
  let brandId: string | null = null;
  if (item.brand) {
    const { data: brand } = await client.from('brands')
      .select('id')
      .eq('name', item.brand)
      .maybeSingle();
    brandId = brand?.id || null;
  }

  const productData = {
    sku,
    name: item.productName,
    category: item.category,
    brand_id: brandId,
    company_id: companyId,
    images: item.mainImageList || [],
    attributes: {
      colorList: item.colorList,
      sizeList: item.sizeList,
      styleList: item.styleList,
      saleSeason: item.saleSeason,
      saleBand: item.saleBand,
      weight: item.weight,
      listingDate: item.listingDate,
      brandName: item.brand, // 如果 brand_id 没匹配上，至少保留品牌名称
    },
    status: item.status === 2 ? 'active' : 'inactive',
    mid_platform_id: String(item.productId),
    sync_at: new Date().toISOString(),
  };

  // Upsert 产品（基于 sku + company_id）
  const { data: product, error: productError } = await client
    .from('products')
    .upsert(productData, { onConflict: 'sku,company_id' })
    .select('id')
    .single();

  if (productError) throw productError;

  // 同步规格
  if (item.skuList && Array.isArray(item.skuList)) {
    await client.from('product_variants')
      .delete()
      .eq('product_id', product.id);

    const variantRecords = item.skuList.map((v: any) => ({
      product_id: product.id,
      sku: v.sku,
      name: `${v.color} / ${v.size}`,
      attributes: { color: v.color, size: v.size, status: v.status },
      is_active: v.status === 1,
    }));

    const { error: variantError } = await client
      .from('product_variants')
      .insert(variantRecords);

    if (variantError) throw variantError;
  }
}

// 辅助函数：日期格式化
function formatDateToString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hour = String(d.getHours()).padStart(2, '0');
  const minute = String(d.getMinutes()).padStart(2, '0');
  const second = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}
```

### 4.2 接口响应

```json
{
  "success": true,
  "data": {
    "synced": 150,
    "failed": 0,
    "sync_log_id": "xxx"
  },
  "message": "成功同步 150 条产品数据"
}
```

---

## 五、产品管理列表页改为只读

### 5.1 前端页面修改（`src/app/(app)/products/list/page.tsx`）

**删除以下功能：**
- [ ] 删除「新增产品」按钮及 `openCreate` 函数
- [ ] 删除行内「编辑」和「删除」按钮
- [ ] 删除 `dialogOpen` 状态及创建/编辑 Dialog
- [ ] 删除 `deleteId` 状态及删除确认 AlertDialog
- [ ] 删除 `handleSave`、`handleDelete` 函数
- [ ] 删除 `form` 状态和 `emptyForm`

**保留以下功能：**
- [ ] 保留「中台同步」按钮和同步 Dialog
- [ ] 保留搜索、公司筛选、品牌筛选、状态筛选

**新增/修改：**

表格列改为：
| 列 | 来源 | 说明 |
|----|------|------|
| SKU | `products.sku` | |
| 产品名称 | `products.name` | |
| 分类 | `products.category` | |
| 品牌 | `products.brand_id` → `brands.name` | |
| **规格数** | `variant_count`（API聚合）| 该产品有多少个SKU规格 |
| **上架店铺数** | `store_count`（API聚合）| 回写字段 |
| **最新上架时间** | `last_listed_at`（API聚合）| 回写字段，格式化显示相对时间 |
| 同步时间 | `products.sync_at` | 相对时间，悬停显示绝对时间 |
| 状态 | `products.status` | |

筛选栏新增：**店铺筛选**（多选下拉，从 `/api/options` 拉取 `stores` 数据）。

当选择店铺筛选时，列表只显示在该店铺上架过的产品（API 参数传递 `storeIds`）。

### 5.2 产品列表 API 修改（`src/app/api/products/route.ts`）

GET 接口修改：
- 查询参数新增 `storeIds`（可选，逗号分隔的店铺 ID 列表）
- 如果传了 `storeIds`，只查询在 `store_products` 中有关联记录且 `store_id` 在列表中的产品
- 返回数据新增三个聚合字段：`variant_count`, `store_count`, `last_listed_at`

**实现方式建议（Supabase/PostgREST 兼容）：**

由于 PostgREST 对复杂聚合支持有限，建议分步查询：

```typescript
// Step 1: 查询产品基础数据（带分页和筛选）
let query = client.from('products').select('*, brand:brands(id, name)', { count: 'exact' });
// 应用 search、companyId、brandId、status 筛选
// 如果传了 storeIds，先通过子查询或 join 过滤

// Step 2: 批量查询聚合数据
const productIds = products.map(p => p.id);

// 查询规格数
const { data: variantCounts } = await client
  .from('product_variants')
  .select('product_id, count(*)')
  .in('product_id', productIds)
  .group('product_id');

// 查询上架店铺统计
const { data: storeStats } = await client
  .from('store_products')
  .select('product_id, store_id, created_at')
  .in('product_id', productIds)
  .is('deleted_at', null); // 如果支持软删除

// Step 3: 组装返回数据
const result = products.map(p => {
  const variants = variantCounts?.filter(v => v.product_id === p.id) || [];
  const stores = storeStats?.filter(s => s.product_id === p.id) || [];
  const storeIds = [...new Set(stores.map(s => s.store_id))];
  const lastListed = stores.length > 0 
    ? Math.max(...stores.map(s => new Date(s.created_at).getTime()))
    : null;

  return {
    ...p,
    variant_count: variants.length > 0 ? variants[0].count : 0,
    store_count: storeIds.length,
    last_listed_at: lastListed ? new Date(lastListed).toISOString() : null,
  };
});
```

> 如果 Supabase 支持 `rpc` 调用存储过程，也可以写一个 PostgreSQL 函数来一次性返回聚合数据，性能更好。

### 5.3 禁用本地产品增删改

- `POST /api/products` → 返回 403：`{ success: false, error: '产品数据只读，禁止本地创建' }`
- `PUT /api/products/[id]` → 返回 403：`{ success: false, error: '产品数据只读，禁止本地编辑' }`
- `DELETE /api/products/[id]` → 返回 403：`{ success: false, error: '产品数据只读，禁止本地删除' }`

或者直接删除这些路由文件。

---

## 六、店铺产品页面微调

文件：`src/app/(app)/products/store-products/page.tsx`

### 6.1 确认当前状态（应该已经正确）
- [ ] 列表筛选是**店铺筛选**（`storeFilter` 从 `stores` 拉取）
- [ ] 文案「待上架」（`pending`）已正确显示
- [ ] 列表中没有显示「库存」列

### 6.2 需要检查并清理
- [ ] 确认 `StoreProduct` 类型中没有引用 `stock_qty`
- [ ] 确认组件中没有显示库存相关的逻辑
- [ ] 如果 `store-products` API 返回了 `stock_qty`，前端忽略不展示即可

---

## 七、开发顺序

请按以下顺序推进：

1. **数据库迁移**
   - 删除 `store_products.stock_qty` 字段
   - 新增 `sync_logs` 表
   - 生成 Drizzle migration SQL

2. **同步 API 重构**
   - 重写 `src/app/api/products/sync/route.ts`
   - 按新的中台 API 规范实现分页拉取、增量同步、日志记录
   - 测试全量同步是否能正确拉取数据

3. **产品列表 API 修改**
   - 修改 `src/app/api/products/route.ts` GET 接口
   - 增加 `storeIds` 参数支持
   - 增加聚合字段（规格数、上架店铺数、最新上架时间）
   - 禁用 POST（返回 403 或删除路由）
   - 禁用 `src/app/api/products/[id]/route.ts` 的 PUT 和 DELETE

4. **产品列表前端修改**
   - 修改 `src/app/(app)/products/list/page.tsx`
   - 删除增删改功能，改为只读展示
   - 新增「规格数」「上架店铺数」「最新上架时间」列
   - 新增「店铺筛选」下拉框
   - 同步时间显示相对时间（如"3小时前"）

5. **验证**
   - 手动触发同步，验证数据正确性
   - 检查产品列表是否正常展示
   - 检查店铺筛选是否正常工作
   - 确认无法本地增删改产品

---

## 八、明确不做

- [ ] 不做产品本地增删改（彻底只读）
- [ ] 不做库存管理相关功能
- [ ] 不做定价规则批量应用（本期只修复产品管理）
- [ ] 不做正式环境授权接入（预留配置，等正式环境提供后再实现）
- [ ] 不做同步定时任务（只保留手动触发，后续再扩展）

---

## 九、上线替换检查清单

上线前必须完成以下替换：

- [ ] `.env` 文件：`MID_PLATFORM_URL` 改为正式环境地址
- [ ] `.env` 文件：配置 `MID_PLATFORM_AUTH_KEY`（正式环境授权密钥）
- [ ] 代码中：取消 `products/sync/route.ts` 里授权 Header 的注释
- [ ] 测试：用正式环境地址做一次全量同步测试
- [ ] 验证：确认同步数据完整且正确

---

*文档生成时间：2026-09-08*
*版本：v1.0*
