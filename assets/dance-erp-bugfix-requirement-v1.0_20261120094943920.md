# Dance ERP 缺陷修复需求文档（安全与质量）

> **⚠️ 重要提示**
> - 本文档来自对当前 main 分支的代码审查，所有条目均为**与需求版本无关的实现缺陷**，不依赖任何需求变更的背景
> - 技术栈：Next.js 16 App Router + TypeScript (strict) + shadcn/ui + Tailwind CSS v4 + Supabase（云端/本地 PostgREST 双环境自动适配）
> - 包管理：**仅允许 pnpm**；新增依赖：`bcryptjs`（纯 JS 实现，无原生编译，适配 Docker 部署）
> - 数据库访问统一使用 `getSupabaseClient()`，API 响应统一使用项目现有的 `ok / fail / paginate`（或 `successResponse / errorResponse`，以现有代码为准）
> - 涉及数据库变更的提供增量迁移脚本，安全可重复执行

---

## 一、概述

审查范围：认证（auth）、用户（users）、待办/提醒（todos / reminders / workbench）、FBA 发货（fba-shipments）、店铺产品（store-products）、渠道总览（channel-overview）六个模块的服务端路由与核心库。

修复分三级：

| 级别 | 含义 | 条目 |
|------|------|------|
| **P0 安全** | 可被未授权利用，造成数据泄露/破坏/身份冒用 | B1~B6 |
| **P1 功能错误** | 功能结果错误，影响日常业务 | B7~B9 |
| **P2 健壮性** | 边界/一致性/性能问题，长期会积累数据债 | B10~B15 |

**部署顺序要求：P0 必须在本次发布；P1 尽量同发布；P2 可拆到下一个迭代。**

---

## 二、P0 安全缺陷（必须立即修复）

### B1. 密码明文存储 + 明文比对

- **位置**：`src/app/api/auth/login/route.ts`、`src/app/api/users/route.ts`（POST 创建用户）
- **现象**：`password_hash` 字段存的是明文密码；登录直接 `user.password_hash !== password` 比较；创建用户时 `password_hash: body.password || '123456'`。
- **风险**：数据库一旦泄露（备份、日志、误授权），全部账号密码直接暴露；且默认密码 `123456` 明文入库。
- **修复方案**：
  1. 安装 `bcryptjs`，封装 `src/lib/password.ts`：
     ```typescript
     import bcrypt from 'bcryptjs';
     export async function hashPassword(plain: string): Promise<string> {
       return bcrypt.hash(plain, 10);
     }
     export async function verifyPassword(plain: string, hash: string | null | undefined): Promise<boolean> {
       if (!hash) return false;                       // 空 hash 一律拒绝
       if (!hash.startsWith('$2')) return false;      // 历史明文数据拒绝（走 B16 迁移，不兼容比对）
       return bcrypt.compare(plain, hash);
     }
     ```
  2. `users/route.ts` 创建用户：`password_hash: await hashPassword(body.password || randomInitialPassword())`（默认密码改为随机 10 位并仅在创建响应中返回一次，或强制首次登录改密——二选一，见验收标准）。
  3. `login/route.ts`：改用 `verifyPassword`。
- **验收标准**：
  - 数据库 `sys_users.password_hash` 中不存在任何明文或 `hashed_` 前缀的值（执行 SQL `SELECT count(*) FROM sys_users WHERE password_hash NOT LIKE '$2%'` 结果为 0）
  - 创建用户后，用新密码可登录；用错误密码登录返回 401
  - 密码包含在任意错误响应/日志中的情况为 0

### B2. password_hash 为 NULL 时密码校验被完全绕过

- **位置**：`src/app/api/auth/login/route.ts`
- **现象**：`if (user.password_hash && user.password_hash !== password)`——`password_hash` 为 NULL 时条件为 false，跳过校验直接登录成功。
- **修复方案**：登录流程改为：先 `verifyPassword`（B1 的函数内部已对 null 返回 false），校验失败统一返回"用户名或密码错误"，**不得区分"用户不存在"与"密码错误"的提示信息**（防账号枚举）。
- **验收标准**：手工把某用户 `password_hash` 置 NULL，用任意密码登录必须 401。

### B3. 修改密码接口写死 u-admin + 假哈希（含应急恢复）

- **位置**：`src/app/api/auth/password/route.ts`
- **现象**（三个连环缺陷）：
  1. 查询与更新全部写死 `.eq('id', 'u-admin')`——**任何用户提交改密，实际都在修改管理员密码**
  2. 假哈希 `` `hashed_${new_password}_${Date.now()}` ``——拼接字符串且含明文；旧密码校验被整段注释（"For demo"）
  3. 连锁后果：u-admin 改密后 `password_hash` 变为 `hashed_...` 格式，login 明文比对永远失败 → **u-admin 从此无法登录**
- **修复方案**：
  1. 修改对象改为**当前登录用户**（`getCurrentUserId(request)`），禁止任何形式指定他人 user_id
  2. 恢复旧密码校验：`verifyPassword(oldPassword, user.password_hash)`，失败 400
  3. 新密码规则：长度 ≥ 8，至少包含字母和数字；落库用 `hashPassword`
  4. 管理员重置他人密码：如需，在 `users/route.ts` 提供单独的 admin-only 重置端点（校验 `isAdminUser`），重置后生成随机密码仅返回一次
- **应急恢复步骤（先于上线执行，文档要求 AI 一并完成）**：
  - 提供脚本 `scripts/reset-admin-password.mjs`（或直接给出 SQL + 说明）：把 `password_hash` 为 `hashed_%` 格式或 NULL 的 u-admin 重置为 bcrypt 哈希的新密码（如 `Dance@2026`），并要求登录后立即修改
- **验收标准**：
  - 普通用户 A 登录后改密，**A 的密码变了，u-admin 的没变**（用两个账号分别登录验证）
  - u-admin 用恢复后的密码可正常登录
  - 旧密码校验生效：旧密码错误时返回 400 且密码未变
  - 新密码以 `$2` 前缀 bcrypt 格式入库

### B4. `x-user-id` 请求头可伪造任意身份

- **位置**：`src/lib/auth.ts` 的 `getCurrentUserId`
- **现象**：cookie 取不到时信任 `request.headers.get('x-user-id')`；伪造 `x-user-id: u-admin` 即获得管理员身份，配合 service_role 的 BYPASSRLS 等于全库读写开放。
- **修复方案**：**删除 header fallback**，只接受 cookie 中的会话身份。若确有服务端对服务调用场景，改为校验一个服务端专用密钥头（如 `x-internal-key`，值存环境变量，仅服务器间调用使用），不得直接信任 user_id 明文。
- **验收标准**：携带 `x-user-id: u-admin` 但无有效 cookie 的请求，访问任意受保护 API 返回 401；带有效 cookie 的正常请求不受影响。

### B5. 店铺产品导入/清除接口完全无鉴权

- **位置**：`src/app/api/store-products/import/route.ts`、`src/app/api/store-products/clear/route.ts`（GET 与 POST）
- **现象**：两个路由从头到尾没有 `getCurrentUserId` 校验，也没有店铺权限校验；`operatorId` 取不到时 fallback 成 `'u-admin'`——**未登录的任何人可以清空任意店铺的全部产品映射（物理删除、不可恢复），或向任意店铺灌入映射数据**。
- **修复方案**：
  1. 两个路由入口统一：`const userId = getCurrentUserId(request); if (!userId) return fail('未登录', 401);`
  2. 参照 `fba-shipments/route.ts` 的现有做法，非 admin 用户必须校验 `user_stores`（user_id + shopId），无关联返回 403
  3. 删除 `'u-admin'` fallback，operatorId 一律使用登录用户
- **验收标准**：
  - 未登录调用 import / clear → 401
  - 登录但无该店铺权限的用户调用 → 403
  - import_logs 中的 operator 与真实登录用户一致

### B6. FBA 货件详情 GET 未登录时跳过权限检查

- **位置**：`src/app/api/fba-shipments/[id]/route.ts`（GET）
- **现象**：`if (userId && !isAdminUser(userId))`——未登录（userId 为空）时直接跳过权限检查返回完整货件数据。同文件 PUT/DELETE 有 401 校验，唯独 GET 漏了。
- **修复方案**：GET 入口加 `if (!userId) return fail('未登录', 401);`，再走原有非 admin 的 user_stores 校验。
- **验收标准**：未登录访问 `/api/fba-shipments/{id}` → 401；有权限用户访问正常。

---

## 三、P1 功能错误（建议同发布修复）

### B7. 待办优先级排序错误（高优先级沉底）

- **位置**：`src/app/api/workbench/summary/route.ts`、`src/app/api/todos/route.ts`
- **现象**：`order('priority', { ascending: false })`——priority 是字符串，`'high' | 'medium' | 'low'` 按字典序降序排列为 low > medium > high，**高优先级待办全部排在最后**，与工作台"最紧急的放最前"的设计意图完全相反。
- **修复方案**：PostgREST 不支持 CASE 排序，改为**内存排序**：按 `priorityWeight = { high: 0, medium: 1, low: 2 }` 升序、同优先级按 `created_at` 升序。数据量为一页 5/20 条，内存排序无性能问题。
  ```typescript
  const weight = { high: 0, medium: 1, low: 2 } as const;
  todos.sort((a, b) => (weight[a.priority] - weight[b.priority]) || (a.created_at < b.created_at ? -1 : 1));
  ```
- **验收标准**：构造 high/medium/low 各一条待办，工作台"我的待办"和 `/todos` 列表页均按 high → medium → low 排列；同优先级早创建的在前。

### B8. 渠道总览筛选时分页 total 错误（翻页翻不全）

- **位置**：`src/app/api/products/channel-overview/route.ts`
- **现象**：应用 store_id / platform_id / status 筛选后，`finalTotal = filteredList.length`——total 是**当前页过滤后剩余的数量**而非全库过滤后的总数。例：某筛选命中 50 个产品，本页 12 个产品中只有 3 个满足渠道筛选，total 显示 3，分页器只有 1 页，其余 37 个产品永远翻不到。
- **修复方案**：先按筛选条件反查命中的 product_id 集合，再对 products 主查询做 `in` + `count: 'exact'`：
  ```typescript
  // Step 1: 渠道筛选命中 store_products
  let spQuery = client.from('store_products').select('product_id');
  if (storeId) spQuery = spQuery.eq('store_id', storeId);
  if (status) spQuery = spQuery.eq('status', status);
  if (platformId) { /* join stores 过滤或先查 stores id 集合 */ }
  const { data: hitSps } = await spQuery;
  const hitProductIds = [...new Set((hitSps || []).map(r => r.product_id))];
  if (hitProductIds.length === 0) return { list: [], total: 0 };
  // Step 2: 主查询带 in + count
  const { data, count } = await client.from('products')
    .select(..., { count: 'exact' })
    .in('id', hitProductIds) ... // 其余筛选 + range
  ```
- **验收标准**：某平台筛选命中 25 个产品、pageSize=12 时，分页器显示 3 页，第 2、3 页能正确取到剩余产品；total 与逐页累加结果一致。

### B9. 聚水潭文件漏数据：同名 SKU 的已映射商品被排除

- **位置**：`src/app/api/fba-shipments/[id]/generate/route.ts`
- **现象**：`mappedItems` 过滤条件为 `mapping_status === 'mapped' && original_sku !== merchant_sku`——后半句错误。当店铺 SKU 与中台 SKU 恰好同名（完全正常的情况）时，即使映射成功也会被排除出聚水潭文件，**该商品漏发**。
- **修复方案**：过滤条件改为只认映射状态与中台 SKU 存在性：
  ```typescript
  const mappedItems = (items || []).filter(
    (it: any) => it.mapping_status === 'mapped' && it.original_sku
  );
  ```
- **验收标准**：构造一行 `merchant_sku` 与 `original_sku` 相同的已映射数据，生成聚水潭文件后该行**存在**；未映射/无 original_sku 的行仍被排除。

---

## 四、P2 健壮性缺陷（可拆到下个迭代）

### B10. 待办完成接口的 flow 流转无表名白名单

- **位置**：`src/app/api/todos/[id]/complete/route.ts`
- **现象**：`flow.table` / `flow.set` 直接取自待办的 `context` 字段（DB 数据，service_role 可绕 RLS 写入）。一旦 todos 表数据被污染，`complete` 可对**任意表任意字段**执行 update，等同一个间接的任意 SQL 更新通道。
- **修复方案**：加服务端白名单：
  ```typescript
  const FLOW_ALLOWED_TABLES: Record<string, string[]> = {
    fba_shipments: ['status'],
  };
  const { table, set } = flow;
  const allowedCols = FLOW_ALLOWED_TABLES[table];
  if (!allowedCols) throw new Error(`非法流转目标表: ${table}`);
  for (const k of Object.keys(set)) if (!allowedCols.includes(k)) throw new Error(`非法流转字段: ${k}`);
  ```

### B11. 待办/提醒幂等去重未按接收人过滤

- **位置**：`src/lib/todo-service.ts`（`createTodo` / `createReminder`）
- **现象**：去重查询只按 `source_type + source_id + type (+status)`，未按 `user_id` 过滤。多人操作同一货件/同一店铺时，第一人已有 pending 待办，后续人的待办会被静默跳过。
- **修复方案**：去重查询增加 `.eq('user_id', userId)`。

### B12. FBA 创建接口 `createdBy` 客户端可控

- **位置**：`src/app/api/fba-shipments/route.ts`（POST）
- **现象**：`createdBy` 取自客户端 formData，未校验是否真实存在；据此创建的装箱待办接收人可被伪造，甚至指向不存在的用户导致待办悬空。
- **修复方案**：删除 formData 中的 createdBy 字段，服务端统一 `getCurrentUserId(request)`，未登录 401。

### B13. 删除货件时关联待办悬挂

- **位置**：`src/app/api/fba-shipments/[id]/route.ts`（DELETE）
- **现象**：创建货件时生成了 `fba_boxing` 待办，但删除货件不清理 → 待办永久指向不存在的货件（角标常亮，点击 404）。
- **修复方案**：DELETE 成功后调用服务层 `completeTodosBySource('fba_shipment', id)`（若服务层尚无此函数则一并补上，状态置为 completed 并记录 action_result `{ auto: true, reason: 'shipment_deleted' }`）。

### B14. 导入未匹配待办 sourceId 带时间戳，重复导入堆积重复待办

- **位置**：`src/app/api/store-products/import/route.ts`
- **现象**：`sourceId: `unmatched-${shopId}-${Date.now()}``——每次导入 sourceId 都不同，幂等去重失效，同一店铺的未匹配待办随导入次数线性堆积。
- **修复方案**：改为固定 `unmatched-${shopId}`，语义为"该店铺当前待处理的未匹配 SKU"；重复导入时若已存在 pending 则跳过（B11 修复后按人过滤）。

### B15. SKU 映射 fallback 正则误裁剪

- **位置**：`src/lib/fba-utils.ts`（`mapShopSkuToOriginalSku`）
- **现象**：对 SKU 做 `-DR`、`-DRA` 等后缀裁剪，若中台 SKU 本身就以这类后缀结尾（如 `BL-DRX`），会被误裁成 `BL` 并映射到错误产品。
- **修复方案**：fallback 结果必须**回表验证**——裁剪后的 SKU 在 `product_variants.sku` 中真实存在才使用，否则放弃该 fallback（该行进入未映射）。正则只作为生成候选的手段，不作为映射成立的依据。

### B16. 货件创建无事务 + 映射状态更新 N+1

- **位置**：`src/app/api/fba-shipments/route.ts`（POST）
- **现象**：① items 插入失败时 shipment 已创建（无回滚，留孤儿主单）；② 映射状态更新逐行 `update`（100 行 = 100+ 次请求），中途失败留脏数据。
- **修复方案**：① items 插入失败时显式删除已创建的 shipment 主单（补偿式回滚，PostgREST 无多语句事务，用 try/catch 补偿）；② 映射更新改为批量：按相同更新值分组后用 `in` + `update` 一次更新（按 `mapping_status + original_sku` 分组），同时更新 `updated_at`。
- **优先级说明**：本项可与 P0 同发布也可延后，**但 B12 必须与 P0 同发布**（同文件改动）。

---

## 五、数据库与依赖变更

1. **新增依赖**：`pnpm add bcryptjs`，`pnpm add -D @types/bcryptjs`
2. **存量数据迁移**（`migrations/021_fix_password_hashes.sql` + 一次性脚本）：
   ```sql
   -- 检查存量（执行后应输出被影响的行，交由管理员确认）
   SELECT id, username FROM sys_users
   WHERE password_hash IS NULL
      OR password_hash NOT LIKE '$2%';
   ```
   - 明文密码（非 `$2` 前缀）：由脚本 `scripts/migrate-passwords.mjs` 逐条 bcrypt 重新哈希（读取 → hash → update），执行前必须备份
   - `hashed_%` 前缀（B3 事故数据）：无法恢复明文，由 `scripts/reset-admin-password.mjs` 重置为管理员指定的新密码（bcrypt 入库）
   - NULL：同上重置流程
   - 迁移完成后执行 B1 验收 SQL
3. **无新增表、无索引变更**（B8 修复使用现有索引即可；如 `store_products` 组合筛选慢，按 B8 联表情况评估后再补）

## 六、开发顺序

1. `src/lib/password.ts` 封装 + `bcryptjs` 安装
2. B4（删 x-user-id fallback）→ B1/B2（login 改用 verifyPassword）→ B3（password 接口重写 + 两个应急脚本）
3. B5（import/clear 鉴权）→ B6（fba GET 鉴权）→ B12（fba POST createdBy 服务端化）
4. B7（优先级内存排序）→ B8（total 修复）→ B9（聚水潭过滤）
5. B10（flow 白名单）→ B11（去重按人）→ B13（删除清待办）→ B14（sourceId 固定）→ B15（fallback 回表验证）→ B16（补偿回滚 + 批量更新）
6. 存量数据迁移脚本执行 + 验收 SQL 核对
7. 全量回归：登录/改密/导入/清除/建货件/生成文件/待办全链路

## 七、明确不做

- [ ] 不做密码复杂度策略的产品化（忘记密码/邮件找回等），仅落实 B3 的基础规则
- [ ] 不改 RBAC 模型与数据范围设计
- [ ] 不引入 JWT/OAuth 等会话机制重构，cookie 会话保持不变
- [ ] 不做聚水潭生成文件的其他格式调整（只修 B9 的过滤条件）
- [ ] 不处理需求层面的差异（如聚水潭 API 导入、状态机校验等），另见需求补完文档

---

*文档生成时间：2026-11-20*
*版本：v1.0*
