# 资质中心需求文档（CPC 资质 + 侧边栏折叠）

> **⚠️ 重要提示**
> - 本需求包含两部分：① 新增一级模块「资质中心」（首期二级菜单：CPC 资质）；② 左侧导航栏一级菜单收起/展开功能
> - 技术栈：Next.js 16 App Router + TypeScript (strict) + shadcn/ui + Tailwind CSS v4 + Supabase（云端/本地 PostgREST 双环境自动适配）
> - 包管理：**仅允许 pnpm**
> - 数据库访问统一使用 `getSupabaseClient()`，API 响应统一使用 `ok / fail / paginate`
> - 迁移脚本：`migrations/021_quality_center.sql`，安全可重复执行

---

## 一、功能概述

### 1.1 资质中心

新增一级菜单「资质中心」（图标 `ShieldCheck`，置于「产品中心」之后）。首期只有一个二级菜单：**CPC 资质**。

**CPC 资质的业务规则：**
- 资质按 **款式（SPU）+ 颜色** 两个维度管理。同一款式有 N 个颜色就需要 N 条资质记录（例：某练功服有黑色、白色 → 需分别做两次资质）。
- 每条资质记录有：**资质状态**、**过期时间**（资质均有有效期）、**附件**（资质证书文件）。
- 支持增删改；新增时款式与颜色从**产品管理**（products / product_variants）数据中选择，不手工输入。

### 1.2 侧边栏折叠

随着一二级菜单增多，左侧导航栏需支持：**一级菜单可收起**（收起后只显示一级菜单本身，隐藏其下所有二级菜单），再次点击展开该一级菜单下全部二级菜单。各一级菜单的收起状态**相互独立**（非手风琴互斥）。

---

## 二、CPC 资质列表页

### 2.1 页面结构

路由：`/quality/cpc`（一级「资质中心」+ 二级「CPC 资质」，菜单数据入 `menus` 表）。

```
┌────────────────────────────────────────────────────────────┐
│ CPC 资质                                                    │
│ [状态 ▼] [品牌 ▼] [公司 ▼]        [搜索 SKU/品名...] [新增资质] │
├────────────────────────────────────────────────────────────┤
│ 款式                    │颜色 │状态    │过期时间   │附件 │备注│操作 │
│─────────────────────────┼─────┼────────┼───────────┼─────┼────┼─────│
│ [图] BL-LEO 女款练功服   │黑色 │●正常   │2027-03-01 │📎PDF│    │编辑 删除
│ [图] BL-LEO 女款练功服   │白色 │⚠已过期 │2026-10-15 │📎PDF│    │编辑 删除
│ [图] BL-SHO  PU舞蹈鞋    │黑色 │◌申请中 │—          │—   │    │编辑 删除
└────────────────────────────────────────────────────────────┘
```

### 2.2 列表字段与口径

| 列 | 说明 |
|----|------|
| 款式 | `products.images` 首图 + `sku` + `name`（超长省略，悬停显示全名） |
| 颜色 | 单条记录的 color 值（纯文本） |
| 状态 | 三态徽章：**正常**（绿）、**已过期**（红）、**申请中**（蓝）。口径见 2.3 |
| 过期时间 | `expires_at` 格式化 `YYYY-MM-DD`；**临期高亮**：距今天 ≤ 30 天时黄色文字 + 悬停提示"剩余 N 天到期" |
| 附件 | 有附件显示 📎 + 文件名，点击新标签下载/预览；无显示 — |
| 备注 | 截断显示，悬停全文 |
| 操作 | [编辑] [删除]（删除需二次确认） |
| （隐藏列，可在列设置打开） | 创建人、创建时间、更新时间 |

**筛选：** 状态（正常/已过期/申请中）、品牌、公司、搜索（款式 SKU/品名模糊，ilike）。
**排序：** 默认按过期时间升序（最紧急的在前）；支持按创建时间倒序切换。
**分页：** page/pageSize，默认 20。

### 2.3 状态口径（重要）

存储层只存两个状态，`已过期` 为**展示层实时推导**，避免"状态字段与实际过期时间不一致"的数据债：

```
status = 'applying'                    → 展示：申请中（此时 expires_at 为空）
status = 'valid' 且 expires_at >= 今天 → 展示：正常
status = 'valid' 且 expires_at <  今天 → 展示：已过期
```

- 「申请中」→「正常」：编辑时把状态改为正常并填写过期时间（或编辑时直接补）。
- 筛选"已过期" = `status='valid' AND expires_at < 今天`；"正常" = `status='valid' AND expires_at >= 今天`；"申请中" = `status='applying'`。服务端实现，前端只传枚举。
- 过期判断以**服务器当天日期**为准（与需求"资质都有有效期"一致，不做时分秒级判断）。

---

## 三、新增 / 编辑

### 3.1 新增资质弹窗

```
┌─────────────────────────────────────┐
│ 新增 CPC 资质                        │
├─────────────────────────────────────┤
│ 款式*:  [ 搜索并选择款式 ▼ ]          │  ← 搜索 products(sku/name)
│         选中后显示: BL-LEO 女款练功服  │
│                                     │
│ 颜色*:  [ 请选择颜色 ▼ ]              │  ← 联动，见 3.2
│                                     │
│ 状态*:  ( ) 申请中   (●) 正常         │
│                                     │
│ 过期时间*: [ 📅 日期选择 ]            │  ← 选"正常"时必填且须 > 今天；
│                                     │    选"申请中"时隐藏/禁用
│ 附件:   [ 上传证书 ]  已传: cpc.pdf  │  ← 选填，见 3.3
│ 备注:   [_________________]          │
├─────────────────────────────────────┤
│  [取消]                 [保存]       │
└─────────────────────────────────────┘
```

**规则：**
- **款式选择**：下拉远程搜索（输入 ≥1 字符触发，`products` 表 `sku`/`name` ilike，最多返回 20 条，按更新时间倒序）；只可选择 `status='active'` 的产品。选中后锁定显示，更换款式需清空颜色重选。
- **颜色联动（关键）**：款式选定后，颜色选项 = 该款式**所有启用规格**（`product_variants.is_active = true`）的 `attributes` jsonb 中 **`color` 键（及中文键 `颜色`，两者都识别）** 的去重值列表。示例逻辑：
  ```typescript
  const { data: variants } = await client.from('product_variants')
    .select('attributes').eq('product_id', productId).eq('is_active', true);
  const colors = [...new Set(
    variants.map(v => v.attributes?.color ?? v.attributes?.['颜色']).filter(Boolean)
  )];
  ```
  - 若该款式规格未维护颜色属性（colors 为空），下拉禁用并提示：「该产品规格未维护颜色属性，请先在数据中台完善」。
- **款式+颜色唯一**：保存前校验同 `product_id + color` 是否已存在记录（未删除的），存在则报错「该款式+颜色已有 CPC 资质记录，请直接编辑原记录」。
- 附件在保存前即上传（拿到 url 后随表单提交），关闭弹窗未保存的孤儿文件由上传接口现有策略处理，不做额外清理。

### 3.2 编辑

- 可改：**状态、过期时间、附件（重新上传替换/移除）、备注**
- **不可改：款式、颜色**（这两个变了等于另一条资质，需删除后新增）
- 编辑弹窗同新增布局，回显原值；附件已有时显示文件名+「替换」「移除」。

### 3.3 附件

- 复用现有 `POST /api/upload`（本地存储），限制类型：`.pdf .jpg .jpeg .png`，大小 ≤ 10MB
- 存储：表内存 `attachment_url`（访问路径）+ `attachment_name`（原始文件名）
- 列表与编辑弹窗中均可点击下载/新标签预览

### 3.4 删除

- 二次确认弹窗：显示「BL-LEO · 黑色」等关键信息
- **物理删除**（与系统内多数模块一致；资质证书文件保留在磁盘，不随记录删除文件）

---

## 四、数据模型

新增表 `cpc_certificates`（命名按资质类型分表，后续其他资质类型新增时另建表，如 `ce_certificates`）：

```typescript
export const cpcCertificates = pgTable("cpc_certificates", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  product_id: varchar("product_id", { length: 36 }).notNull(), // 款式 products.id
  color: varchar("color", { length: 100 }).notNull(),          // 颜色（来自规格属性）
  status: varchar("status", { length: 20 }).notNull().default("applying"), // applying | valid
  expires_at: date("expires_at"),                              // 正常状态必填；申请中可空
  attachment_url: varchar("attachment_url", { length: 500 }),
  attachment_name: varchar("attachment_name", { length: 300 }),
  remark: varchar("remark", { length: 500 }),
  company_id: varchar("company_id", { length: 36 }),           // 冗余产品的公司，便于按公司筛选
  brand_id: varchar("brand_id", { length: 36 }),               // 冗余品牌，同上
  created_by: varchar("created_by", { length: 36 }),
  updated_by: varchar("updated_by", { length: 36 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  // 同款式+颜色唯一（保证不重复建资质）
  uniqueIndex("cpc_certificates_product_color_idx").on(table.product_id, table.color),
  index("cpc_certificates_status_idx").on(table.status, table.expires_at),
  index("cpc_certificates_company_idx").on(table.company_id),
]);
```

迁移脚本要点（`021_quality_center.sql`）：`CREATE TABLE IF NOT EXISTS` + 唯一索引/普通索引 `IF NOT EXISTS` + 对 service_role 授权（沿用现有规范）；company_id/brand_id 在新增时由服务端从产品冗余写入，**不做外键强约束**（与现有表风格一致）。

---

## 五、API 设计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/quality/cpc` | 列表。参数：status（normal/expired/applying，服务端按 2.3 口径翻译为查询条件）、company_id、brand_id、search、page、pageSize。返回行内附加 `display_status`（normal/expired/applying）、`days_to_expire`（剩余天数，可为负） |
| POST | `/api/quality/cpc` | 新增。校验：产品存在且 active、颜色非空、款式+颜色唯一、valid 时 expires_at 必填且 > 今天；写 company_id/brand_id/created_by |
| GET | `/api/quality/cpc/[id]` | 详情 |
| PUT | `/api/quality/cpc/[id]` | 编辑（锁定 product_id/color 不可改；校验同新增） |
| DELETE | `/api/quality/cpc/[id]` | 删除 |
| GET | `/api/quality/cpc/product-colors?product_id=` | **颜色联动接口**：返回该款式启用规格的颜色去重列表 `[{ color: '黑色' }, ...]`，供新增弹窗使用 |

**权限**：沿用现有规范——未登录 401；非 admin 按数据范围过滤（company 范围看本公司的，all/self 规则与现有模块一致；本期数据量小，可简化为：非 admin 仅看 `company_id` 属于自己公司的记录，实现方式与现有模块保持一致即可）。

---

## 六、侧边栏折叠功能

### 6.1 交互规则

- 侧边栏每个含二级菜单的一级菜单项，右侧增加 chevron 图标（`ChevronRight/ChevronDown`）
- 点击一级菜单文字或图标 → 收起/展开该组二级菜单，chevron 同步旋转
- **各组相互独立**：收起 A 不影响 B 的展开状态
- **默认全部展开**
- **当前页强制展开**：若用户刷新/直达链接进入某二级页面，其所属一级菜单自动展开（无视 localStorage 中的收起状态）
- 无二级菜单的一级菜单（如工作台）不显示 chevron，行为不变

### 6.2 状态持久化

- 收起的一级菜单 `code` 数组存 `localStorage`（key：`dance-erp.sidebar.collapsed`，JSON 数组）
- 切换时读写 localStorage；读取失败（异常 JSON）回退默认全展开
- 纯前端实现，不涉及后端与接口

### 6.3 视觉要求

- 收起态：一级菜单项保持现有样式（图标+名称），二级区域整体收起（高度动画 150ms，或瞬时收起均可，实现从简）
- chevron：`h-4 w-4`，展开时 `ChevronDown`，收起时 `ChevronRight`，`text-muted-foreground`
- 收起状态下当前页恰好在该组时：一级菜单项高亮（沿用现有 active 样式）但二级仍收起——点击一级菜单先展开，不直接跳转（若该一级无默认页）；一级菜单本身有页面（如工作台为独立项）则不受此规则影响

---

## 七、菜单与权限初始化

- `menus` 初始化数据（入 init-data 脚本，幂等）：
  - 一级：资质中心 `/quality`，图标 `ShieldCheck`，排序在「产品中心」之后
  - 二级：CPC 资质 `/quality/cpc`，图标 `FileBadge`
- `sys_role_menus`：为 admin 角色分配上述菜单；其他角色由管理员在角色管理中自行分配（沿用现有机制）

---

## 八、开发顺序

1. 迁移脚本 + schema.ts 类型 + `types.ts`
2. API 层：list（含状态口径与 days_to_expire）/ create / [id] get+put+delete / product-colors
3. 新增/编辑弹窗（款式远程搜索 + 颜色联动 + 附件上传）
4. 列表页（筛选、临期高亮、附件下载、删除二次确认）
5. 侧边栏折叠（localStorage 持久化 + 当前页强制展开）
6. 菜单初始化与角色分配
7. 验证：同一款式两个颜色各建一条 → 列表三态展示正确 → 改过期时间到昨天 → 状态变已Expired并出现在"已过期"筛选 → 同款式+颜色重复新增被拦截 → 刷新后侧边栏收起状态保持

---

## 九、明确不做

- [ ] 不做资质到期自动提醒/待办（后续接入待办模块时再补）
- [ ] 不做其他资质类型（CE、检测报告等），表结构按类型分表，后续照 CPC 模板扩展
- [ ] 不做附件在线预览（仅下载/新标签打开）
- [ ] 不做批量导入资质（后续有需求再补）
- [ ] 资质附件文件不做磁盘清理策略
- [ ] 侧边栏折叠状态不做按用户云端同步（仅本机 localStorage）

---

*文档生成时间：2026-11-22*
*版本：v1.0*
