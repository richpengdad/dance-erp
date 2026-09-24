# 待办与提醒模块需求文档

> **⚠️ 重要提示**
> - 本需求为新增一级大模块「待办与提醒」，并顺带重构现有工作台（`/dashboard`）
> - 技术栈：Next.js 16 App Router + TypeScript (strict) + shadcn/ui + Tailwind CSS v4 + Supabase（云端/本地 PostgREST 双环境自动适配）
> - 包管理：**仅允许 pnpm**
> - 数据库访问统一使用 `getSupabaseClient()`，API 响应统一使用 `successResponse` / `errorResponse`
> - 所有新增表遵循现有规范：`VARCHAR(36)` 主键（`gen_random_uuid()`）、`created_at`/`updated_at`、snake_case 字段、增量迁移脚本安全可重复执行

---

## 一、功能概述

### 1.1 模块定位

新增「待办与提醒」一级模块，为系统内各业务流程提供统一的**消息通知**与**人工待办**能力：

| 类型 | 定义 | 结束条件 | 举例 |
|------|------|---------|------|
| **提醒（Reminder）** | 系统发给指定帐号的单向通知 | **已读**即结束 | 「Amazon-US 店铺产品同步失败，点击查看」 |
| **待办（Todo）** | 需要人工执行后续操作的任务，操作完成后业务流程才可继续流转 | **完成指定动作**才结束 | 「FBA 货件 FBA-20260924-001 已生成箱单，请填写头程物流单号」 |

### 1.2 核心业务规则

1. 提醒 = 看。待办 = 做。两者在数据、页面、角标上完全分开。
2. 待办有三种动作形态：
   - **confirm**：纯确认（点击"完成"按钮即可，如"已收到，知晓"）
   - **link**：点击跳转指定页面处理（处理动作发生在目标页面，如"去处理 SKU 映射"），跳转后由用户在目标页面完成业务操作，再回来点"完成"；目标页面完成业务动作时可调用服务层自动完成关联待办
   - **form**：在弹窗内填写字段提交（如填写物流单号、填写实际到货数量），提交即完成
3. 待办可携带**业务上下文**（`context` jsonb），可配置完成后**自动流转业务状态**（由服务层执行，见 8.3）。
4. 提醒与待办均按**接收人**（`user_id`）隔离，遵循现有 RBAC：管理员可见全部，普通用户仅见自己的。

### 1.3 一期接入的业务触发点

| # | 触发时机 | 类型 | 动作形态 | 说明 |
|---|---------|------|---------|------|
| 1 | FBA 货件创建成功（导入 Excel 生成 draft） | 待办 | link | 跳转货件详情完成装箱 |
| 2 | FBA 箱单生成成功（status=generated） | 待办 | form | 填写头程物流商、物流单号；提交后货件状态自动流转为 shipped |
| 3 | 店铺产品 Excel 导入完成 | 提醒 | — | 通知导入结果（含未匹配数） |
| 4 | 店铺产品导入存在未匹配 SKU | 待办 | link | 跳转店铺产品页处理 |
| 5 | 店铺产品同步出现失败（`sync_error` 非空） | 提醒 | — | 通知操作者 |
| 6 | 定价规则批量应用完成 | 提醒 | — | 通知应用成功数量 |
| 7 | 汇率超过 7 天未更新 | 提醒 | — | 由"系统巡检"手动/定时触发 |

> 触发点埋点位置与实现细节见「八、业务触发点」。巡检机制见 8.4。

---

## 二、整体交互设计

### 2.1 页面与入口总览

```
┌──────────────────────────────────────────────────────────┐
│  AppLayout（所有 (app) 路由页面共享）                        │
│                                                          │
│  ┌────────┐                                              │
│  │ Sidebar│   内容区                                      │
│  │        │   ┌──────────────────────────────────────┐   │
│  │        │   │ /dashboard  工作台（重构）            │   │
│  │        │   │ /todos      待办列表页（新增）         │   │
│  │        │   │ /reminders  提醒列表页（新增）         │   │
│  │        │   └──────────────────────────────────────┘   │
│  └────────┘                                              │
│                                                          │
│  ◉悬浮工具栏（左下角常驻，fixed，全页面可见）                  │
└──────────────────────────────────────────────────────────┘
```

### 2.2 悬浮工具栏（核心入口）

在 `AppLayout` 左下角新增常驻悬浮工具栏（fixed 定位），三个图标按钮一排，**均不展示文字**：

```
┌───────────────────────────┐
│ [✓]  [🔔]  [⚙]           │   ← 无文字，仅图标
└───────────────────────────┘
```

| 按钮 | 图标（Lucide） | 跳转 | 角标/高亮规则 |
|------|---------------|------|--------------|
| 待办 | `ListTodo` | `/todos` | 有未完成待办：主色图标 + 红色数字角标（未完成总数） |
| 提醒 | `Bell` | `/reminders` | 有未读提醒：主色图标 + 红点（不显示数字，仅未读存在性） |
| 系统设置 | `Settings` | `/system` | 永远置灰（muted），无角标 |

**置灰规则（高亮 → 置灰）：**
- 待办：未完成待办数 = 0 → 图标置灰（`text-muted-foreground`），角标消失
- 提醒：未读提醒数 = 0 → 图标置灰，红点消失
- 三个按钮中"系统设置"始终置灰样式，仅 hover 时略亮，用于视觉上与另外两个"业务"按钮区分

**样式要求：**
- 容器：`fixed bottom-4 left-4 z-50`，竖向还是横向一排——**横向一排**，圆角卡片容器（`rounded-full` 胶囊样式，`bg-background border shadow-lg`），按钮间 `gap-1`
- 每个按钮：`h-10 w-10 rounded-full flex items-center justify-center`，`active:scale-95`，`transition-all duration-200`
- 角标：右上角 `absolute -top-1 -right-1 h-4 min-w-4 rounded-full bg-destructive text-destructive-foreground text-[10px]` 数字居中
- 高亮图标：`text-primary`；置灰：`text-muted-foreground`
- 提醒红点：`h-2 w-2 rounded-full bg-destructive`（纯红点，不显示数量）
- 胶囊容器本身也随状态变化：有待办/提醒未完成时容器边框用 `border-primary/40`，全完成时用 `border-border`

**数据刷新：**
- 客户端组件，进入 AppLayout 后请求一次 `GET /api/workbench/summary`
- 之后每 30 秒轮询一次同一接口（`setInterval`，组件卸载清除）
- 用户点击角标跳转列表页、或浏览器标签页 `visibilitychange` 回到前台时立即刷新一次

### 2.3 待办列表页 `/todos`

**布局：** 顶部筛选栏 + 待办卡片列表（不是表格，用卡片，因为要承载操作按钮和业务摘要）。

```
┌────────────────────────────────────────────────────────┐
│ 待办                          [筛选: 状态▼] [类型▼] [搜索] │
├────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────────────┐  │
│ │ ● FBA 货件 FBA-20260924-001 待填写头程物流信息      │  │
│ │   店铺: Amazon-US · 计划: 9月补货计划               │  │
│ │   创建于 09-24 10:23 · [高]                        │  │
│ │                              [去处理]  [忽略]       │  │
│ └──────────────────────────────────────────────────┘  │
│ ┌──────────────────────────────────────────────────┐  │
│ │ ○ FBA 货件 FBA-20260920-003 待完成装箱              │  │
│ │   ...                              [去处理]  [忽略] │  │
│ └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

**要求：**
- 状态筛选：全部 / 未完成（默认）/ 已完成 / 已忽略
- 类型筛选：按 `type`（见数据模型枚举）筛选
- 搜索：按标题模糊搜索
- 分页：page/pageSize，每页 20
- 每条待办卡片显示：状态点（●未完成 ○已完成/已忽略）、标题、业务摘要（subtitle，来自 context 渲染）、来源信息（店铺等）、创建时间、优先级标签、到期时间（如有， overdue 红色高亮）
- 操作按钮按 `action_type` 渲染：
  - `confirm` → [完成]
  - `link` → [去处理]（跳转 `link_url`，带上 `?todoId=xxx`），已完成业务操作后回来可点 [完成]；同时在跳转目标页面完成业务动作时服务层自动完成待办（见 8.3）
  - `form` → [去处理]（打开处理弹窗）
- [忽略]：二次确认后状态置为 `ignored`（软关闭，不算完成，也不出现在未完成角标中）
- 已完成/已忽略的卡片折叠弱化展示（可筛选查看）

### 2.4 提醒列表页 `/reminders`

**布局：** 顶部筛选栏 + 表格列表（提醒内容相对短，适合表格）。

```
┌──────────────────────────────────────────────────────────┐
│ 提醒                                   [未读▼] [全部已读] │
├──────────────────────────────────────────────────────────┤
│ ○ 店铺产品导入完成 · Amazon-US · 成功42条/未匹配3条  09-24│
│ ● 店铺产品同步失败 · Amazon-US · token 过期          09-23│
│ ...                                                      │
└──────────────────────────────────────────────────────────┘
```

**要求：**
- 未读提醒行加粗 + 左侧蓝点，已读行置灰
- 筛选：全部 / 未读（默认）/ 已读
- 行点击：弹出详情（或展开行内），展示完整内容；点击"知道了"或打开详情即标记已读
- 顶部[全部已读]：二次确认后当前筛选条件下全部标记已读
- 分页：page/pageSize

### 2.5 待办处理弹窗（form 类型）

`action_type = form` 的待办，点击[去处理]弹出：

```
┌─────────────────────────────┐
│  处理待办                    │
├─────────────────────────────┤
│  FBA 货件 FBA-20260924-001   │
│  待填写头程物流信息           │
│                             │
│  物流商*: [ 请选择 ▼ ]        │
│  物流单号*: [____________]   │
│  备注:    [____________]     │
│                             │
│  提交后货件状态将流转为「已发货」│
├─────────────────────────────┤
│  [取消]            [提交并完成]│
└─────────────────────────────┘
```

**要求：**
- 表单字段由待办记录中的 `form_fields` jsonb 动态渲染（见 3.3），使用 react-hook-form + zod 校验（遵循现有表单规范）
- 提交调用 `POST /api/todos/[id]/complete`，body 为 `{ action_data: {...} }`
- 服务端完成动作：校验字段 → 执行业务流转回调 → 待办置为 completed → 返回最新业务数据
- 成功后弹窗关闭、列表刷新、悬浮工具栏角标刷新，toast 提示「待办已完成」

---

## 三、数据模型

在 `src/storage/database/shared/schema.ts` 新增两张表（风格与现有表完全一致）：

```typescript
// ==================== 待办与提醒 ====================

// 待办类型（代码常量，DB 存字符串）
export const TODO_TYPES = [
  "fba_boxing",        // FBA 货件待装箱
  "fba_logistics",     // FBA 货件待填写头程物流
  "import_unmatched",  // 导入未匹配 SKU 处理
] as const;

// 待办
export const todos = pgTable("todos", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(), // 接收人
  type: varchar("type", { length: 50 }).notNull(),       // TODO_TYPES
  title: varchar("title", { length: 300 }).notNull(),
  subtitle: varchar("subtitle", { length: 500 }),        // 业务摘要（卡片副标题）
  priority: varchar("priority", { length: 10 }).default("medium").notNull(), // high | medium | low
  status: varchar("status", { length: 20 }).default("pending").notNull(),   // pending | completed | ignored
  action_type: varchar("action_type", { length: 20 }).notNull(), // confirm | link | form
  link_url: varchar("link_url", { length: 500 }),        // action_type=link 时的跳转地址
  form_fields: jsonb("form_fields"), // action_type=form 时的字段定义，见 3.3
  context: jsonb("context"),         // 业务上下文（渲染 subtitle、流转回调入参），见 3.4
  due_at: timestamp("due_at", { withTimezone: true }),   // 到期时间，可空
  source_type: varchar("source_type", { length: 50 }),   // 来源业务：fba_shipment | store_product_import | ...
  source_id: varchar("source_id", { length: 36 }),       // 来源业务ID
  action_result: jsonb("action_result"),                 // 完成时提交的数据回执
  completed_by: varchar("completed_by", { length: 36 }),
  completed_at: timestamp("completed_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("todos_user_status_idx").on(table.user_id, table.status),
  index("todos_user_created_idx").on(table.user_id, table.created_at),
  index("todos_type_idx").on(table.type),
  index("todos_source_idx").on(table.source_type, table.source_id),
]);

// 提醒
export const reminders = pgTable("reminders", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  user_id: varchar("user_id", { length: 36 }).notNull(), // 接收人
  type: varchar("type", { length: 50 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  content: text("content"),                              // 详细内容
  link_url: varchar("link_url", { length: 500 }),        // 可选跳转
  source_type: varchar("source_type", { length: 50 }),
  source_id: varchar("source_id", { length: 36 }),
  is_read: boolean("is_read").default(false).notNull(),
  read_at: timestamp("read_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("reminders_user_read_idx").on(table.user_id, table.is_read, table.created_at),
  index("reminders_source_idx").on(table.source_type, table.source_id),
]);
```

### 3.3 form_fields 结构约定（action_type = form）

```jsonc
{
  "fields": [
    { "name": "carrier", "label": "物流商", "type": "select",
      "required": true,
      "options": ["DHL", "FedEx", "UPS", "海运专线"] },
    { "name": "tracking_no", "label": "物流单号", "type": "text", "required": true },
    { "name": "remark", "label": "备注", "type": "text", "required": false }
  ],
  "submit_hint": "提交后货件状态将流转为「已发货」"   // 弹窗底部提示文案
}
```

字段 type 支持 `text | number | select`，前端据此渲染 Input / Input(type=number) / Select，zod schema 动态生成（required → `.min(1)`，number → `z.coerce.number()`）。

### 3.4 context 结构约定（业务上下文）

jsonb，内容自由，但约定以下通用键：

| 键 | 说明 |
|----|------|
| `store_name` | 相关店铺名（用于卡片副标题、提醒文案渲染） |
| `shipment_no` / `shipment_id` | FBA 货件关联 |
| `stats` | 相关统计（如 `{ success: 42, unmatched: 3 }`） |
| `flow` | 完成后的流转指令，见下 |

`flow`（可选，用于完成后自动流转业务状态）：

```jsonc
{
  "flow": {
    "table": "fba_shipments",        // 目标表
    "id_key": "shipment_id",         // 从 context 取 ID 的键
    "set": { "status": "shipped" }   // 要更新的字段
  }
}
```

---

## 四、工作台（/dashboard）重构

### 4.1 重构原因

现有工作台仅展示产品/店铺/货件等静态计数卡片，对日常操作没有指导价值。重构方向：**以"我的事"为中心**——用户打开系统第一眼看到「我现在要做什么、有什么新消息」。

### 4.2 新布局

```
┌────────────────────────────────────────────────────────────────┐
│ 早上好，张三 👋  2026-09-24 星期三        待办 3 · 未读提醒 2      │
├────────────────────────────────────────────────────────────────┤
│ ┌─ 我的待办（2/3 宽）─────────────┐ ┌─ 提醒（1/3 宽）──────────┐ │
│ │ ① FBA 货件 FBA-... 填写物流  [去处理]│ │ ● 导入完成 Amazon-US      │ │
│ │ ② 未匹配SKU 3条 处理       [去处理]│ │   成功42条/未匹配3条       │ │
│ │ ③ FBA 货件 ... 装箱        [去处理]│ │ ● 同步失败 Amazon-US      │ │
│ │                       [查看全部 →]│ │                [全部已读]│ │
│ └──────────────────────────────────┘ └─────────────────────────┘ │
│ ┌─ 进行中货件（最近5条）────────────────────────────────────────┐ │
│ │ 单号          店铺        状态      箱数   创建时间             │ │
│ │ FBA-...-001  Amazon-US   待发货    12   09-24                 │ │
│ │ ...                                                           │ │
│ └───────────────────────────────────────────────────────────────┘ │
│ ┌─ 数据速览（单行小卡片，4个）───────────────────────────────────┐ │
│ │ 在售店铺 12 · 在售产品 368 · 本周新建货件 3 · 待映射SKU 7       │ │
│ └───────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

**区块说明：**

| 区块 | 数据 | 交互 |
|------|------|------|
| 顶部条 | 问候语 + 今天日期 + 「待办 X · 未读提醒 Y」 | 点击数字分别跳转 /todos、/reminders |
| 我的待办 | 未完成待办按 `priority desc, created_at asc` 取前 5 条 | 行内[去处理]按钮（按 action_type 行为同 2.5）；区块标题右侧「查看全部 →」跳 /todos |
| 提醒 | 未读提醒按 `created_at desc` 取前 5 条 | 行点击展开内容并标记已读；区块右下「全部已读」按钮 |
| 进行中货件 | `fba_shipments` 中 status in (draft, boxed, generated) 最近 5 条 | 行点击跳货件详情；列：单号/店铺名(联 stores)/状态徽章/总箱数/创建时间 |
| 数据速览 | 单行 4 个小数字：在售店铺数、在售产品数（status=active）、本周新建货件数、待映射 SKU 数（fba_shipment_items.mapping_status='pending'） | 纯展示，无跳转 |

**移除**：现有 dashboard 的静态计数卡片全部移除，`GET /api/dashboard/stats` 由 `GET /api/workbench/summary` 取代（旧接口可保留返回空或删除，开发时由实现 AI 决定，倾向删除旧页面逻辑）。

### 4.3 工作台与工作台接口

`GET /api/workbench/summary` 一次性返回（工作台 + 悬浮工具栏共用，避免多次请求）：

```jsonc
{
  "todo_count": 3,              // 未完成待办总数（不含 ignored）
  "reminder_unread_count": 2,
  "todos": [ /* 前5条未完成待办，字段同 GET /api/todos 单行 */ ],
  "reminders": [ /* 前5条未读提醒 */ ],
  "active_shipments": [ /* 进行中货件前5条 */ ],
  "quick_stats": {
    "active_stores": 12,
    "active_products": 368,
    "week_shipments": 3,
    "pending_mapping_skus": 7
  }
}
```

权限规则：非管理员仅统计/返回**自己**（user_id = 当前登录用户）的待办与提醒；管理员额外可见 data_scope 内的（一期简化：只看自己的即可，后续再扩展）。

---

## 五、API 设计

全部遵循现有 REST 规范（`/api/{resource}`，search/page/pageSize 筛选，successResponse/errorResponse）。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/workbench/summary` | 工作台+悬浮工具栏汇总（4.3） |
| GET | `/api/todos` | 待办列表。参数：status（默认 pending）、type、search、page、pageSize |
| GET | `/api/todos/[id]` | 待办详情 |
| POST | `/api/todos/[id]/complete` | 完成待办。body：`{ action_data?: object }`；form 类型必填并校验 form_fields；成功后按 context.flow 执行业务流转 |
| POST | `/api/todos/[id]/ignore` | 忽略待办 |
| GET | `/api/reminders` | 提醒列表。参数：is_read（默认 false）、page、pageSize |
| POST | `/api/reminders/[id]/read` | 标记已读 |
| POST | `/api/reminders/read-all` | 全部已读（body 可带 is_read 条件，默认全部未读） |
| POST | `/api/system/checks/run` | 手动触发系统巡检（8.4） |

**complete 的服务端流程（伪代码）：**

```typescript
async function completeTodo(todoId: string, actionData: object, operatorId: string) {
  const todo = await getTodo(todoId);
  assert(todo.status === "pending", "待办已完成或已关闭");

  // 1. form 类型：校验字段
  if (todo.action_type === "form") {
    validateByFormFields(todo.form_fields, actionData); // zod 动态校验
  }

  // 2. 业务流转（context.flow 存在时）
  if (todo.context?.flow) {
    const { table, id_key, set } = todo.context.flow;
    const bizId = todo.context[id_key];
    await getSupabaseClient().from(table).update(set).eq("id", bizId);
    // 例：fba_shipments.status draft/boxed/generated → shipped
  }

  // 3. 更新待办
  await db.todos.update({
    status: "completed",
    action_result: actionData ?? null,
    completed_by: operatorId,
    completed_at: new Date().toISOString(),
  });
}
```

---

## 六、服务层与触发点埋点

### 6.1 服务层

新建 `src/lib/todo-service.ts`，导出以下函数供各 API 路由调用（**业务代码不允许直接 insert todos/reminders 表**）：

```typescript
// 创建待办；同一 source_type+source_id+type 已存在 pending 记录时跳过（幂等）
export async function createTodo(params: {
  userId: string; type: string; title: string; subtitle?: string;
  priority?: "high" | "medium" | "low";
  actionType: "confirm" | "link" | "form";
  linkUrl?: string; formFields?: object; context?: object;
  sourceType?: string; sourceId?: string; dueAt?: string;
}): Promise<void>;

// 完成来源业务的全部关联待办（在业务动作发生时自动调用，如货件状态已流转）
export async function completeTodosBySource(
  sourceType: string, sourceId: string, operatorId: string
): Promise<void>;

// 创建提醒；同一 source_type+source_id+type 的未读提醒去重
export async function createReminder(params: {
  userId: string; type: string; title: string; content?: string;
  linkUrl?: string; sourceType?: string; sourceId?: string;
}): Promise<void>;
```

### 6.2 触发点埋点清单

| 埋点位置 | 触发代码（伪代码） | 说明 |
|---------|-------------------|------|
| `POST /api/fba-shipments`（创建货件成功，事务内） | `createTodo({ userId: operator, type: "fba_boxing", title: `FBA 货件 ${shipment_no} 待完成装箱`, actionType: "link", linkUrl: `/fba-shipments/${id}`, context: { shipment_id, shipment_no, store_name }, sourceType: "fba_shipment", sourceId: id })` | 默认接收人 = 当前操作人；如店铺配置了 operator_ids，则给每个操作人都建 |
| `POST /api/fba-shipments/[id]/generate`（箱单生成成功） | `createTodo({ type: "fba_logistics", title: `FBA 货件 ${shipment_no} 待填写头程物流`, actionType: "form", formFields: { fields: [物流商(select), 物流单号(text)], submit_hint: "提交后货件状态将流转为「已发货」" }, context: { shipment_id, shipment_no, store_name, flow: { table: "fba_shipments", id_key: "shipment_id", set: { status: "shipped" } } }, ... })`；同时 `completeTodosBySource("fba_shipment", id)` 自动完成装箱待办 | 流程流转示例：填写物流 → 货件 shipped |
| `POST /api/store-products/import`（导入完成） | `createReminder({ title: "店铺产品导入完成", content: `店铺 ${store_name}：成功 ${success} 条，未匹配 ${unmatched} 条`, ... })`；unmatched > 0 时再 `createTodo({ type: "import_unmatched", title: `导入存在 ${unmatched} 条未匹配 SKU`, actionType: "link", linkUrl: "/products/store-products", context: { stats } })` | 提醒 + 待办组合 |
| 店铺产品同步失败（sync_error 非空的记录产生时，同步接口内） | `createReminder({ type: "store_sync_error", title: `店铺产品同步失败 · ${store_name}`, content: sync_error, linkUrl: "/products/store-products" })` | |
| `POST /api/pricing-rules/apply`（批量应用完成） | `createReminder({ title: "定价批量应用完成", content: `成功应用 ${count} 条价格` })` | |
| 巡检（8.4） | 见下 | |

### 6.3 业务侧自动完成待办

在业务流程状态发生流转的 API 中调用 `completeTodosBySource`，避免"业务已做完、待办还挂着"：

- `fba_shipments.status` 被改为 `boxed`（装箱保存）→ 完成 `fba_boxing` 待办
- `fba_shipments.status` 被改为 `shipped` → 完成 `fba_logistics` 待办（除 complete 接口外，其他修改货件的入口也要调）

### 6.4 系统巡检

一期**不做后台定时任务**，提供手动触发接口 `POST /api/system/checks/run`（管理员），执行以下检查并按规则发提醒：

| 检查项 | 规则 | 产出 |
|--------|------|------|
| 汇率新鲜度 | `exchange_rates` 最新 effective_date 距今 > 7 天 | 提醒发给管理员：「汇率已 N 天未更新，请及时维护」 |
| 同步失败存量 | store_products.sync_error 非空的店铺数 > 0 | 提醒相关店铺操作人 |

返回 `{ checked: n, reminders_created: n }`。后续接 cron 时直接复用同一巡检函数。

---

## 七、前端组件结构

```
src/
├── app/(app)/
│   ├── dashboard/page.tsx          # 重构（4）
│   ├── todos/page.tsx              # 新增
│   ├── reminders/page.tsx          # 新增
│   └── layout.tsx                  # 引入 <FloatingDock />
├── components/
│   ├── layout/
│   │   └── floating-dock.tsx       # 新增：左下角悬浮工具栏（客户端组件，30s 轮询 summary）
│   ├── todo/
│   │   ├── todo-card.tsx           # 待办卡片（列表页 + 工作台复用）
│   │   └── todo-action-dialog.tsx  # form 类型处理弹窗（动态渲染 form_fields + zod 校验）
│   └── reminder/
│       └── reminder-list.tsx       # 提醒列表（列表页 + 工作台复用）
├── lib/
│   ├── todo-service.ts             # 新增：服务层（6.1）
│   └── types.ts                    # 追加 Todo、Reminder、WorkbenchSummary 类型
└── app/api/
    ├── workbench/summary/route.ts  # 新增
    ├── todos/...                   # 新增（list / [id] / [id]/complete / [id]/ignore）
    ├── reminders/...               # 新增（list / [id]/read / read-all）
    └── system/checks/run/route.ts  # 新增
```

**侧边栏菜单**：新增两个菜单项（依赖现有 menus 表初始化数据，加入 init-data 脚本）：
- 「待办与提醒」分组 → 待办（`/todos`）、提醒（`/reminders`），图标 `ListTodo` / `Bell`，置于「工作台」之后
- 为 admin 角色分配新菜单（role_menus 初始化插入）

---

## 八、数据库迁移

新建 `migrations/011_todos_reminders.sql`（安全可重复执行），同步更新 `migrations/001_init.sql`：

```sql
CREATE TABLE IF NOT EXISTS todos (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(300) NOT NULL,
  subtitle VARCHAR(500),
  priority VARCHAR(10) NOT NULL DEFAULT 'medium',
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  action_type VARCHAR(20) NOT NULL,
  link_url VARCHAR(500),
  form_fields JSONB,
  context JSONB,
  due_at TIMESTAMPTZ,
  source_type VARCHAR(50),
  source_id VARCHAR(36),
  action_result JSONB,
  completed_by VARCHAR(36),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS todos_user_status_idx ON todos(user_id, status);
CREATE INDEX IF NOT EXISTS todos_user_created_idx ON todos(user_id, created_at);
CREATE INDEX IF NOT EXISTS todos_type_idx ON todos(type);
CREATE INDEX IF NOT EXISTS todos_source_idx ON todos(source_type, source_id);

CREATE TABLE IF NOT EXISTS reminders (... 同上结构 ...);
CREATE INDEX IF NOT EXISTS reminders_user_read_idx ON reminders(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS reminders_source_idx ON reminders(source_type, source_id);

-- PostgREST 角色授权（沿用现有规范）
GRANT SELECT, INSERT, UPDATE, DELETE ON todos, reminders TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
```

---

## 九、开发顺序

1. **数据模型 + 迁移**：schema.ts 两张表、011 迁移脚本、types.ts 类型
2. **服务层**：`todo-service.ts`（createTodo / createReminder / completeTodosBySource，含幂等去重）
3. **API 层**：todos / reminders / workbench/summary / checks 路由
4. **悬浮工具栏**：floating-dock 组件 + AppLayout 接入 + 轮询
5. **待办列表页 + 处理弹窗**：todo-card、todo-action-dialog
6. **提醒列表页**
7. **工作台重构**：新 dashboard 页面
8. **业务埋点**：6.2 清单全部接入
9. **菜单/权限初始化**：menus、role_menus 数据
10. **验证**：完整走通「建货件 → 待办出现 → 装箱 → 装箱待办自动消失 → 生成箱单 → 物流待办 → 填写物流 → 货件 shipped + 待办完成 → 角标置灰」全链路

---

## 十、明确不做

- [ ] 不做 WebSocket / SSE 实时推送（30s 轮询即可）
- [ ] 不做提醒的站外触达（邮件/短信/企业微信）
- [ ] 不做待办的转交、多人协同办理、评论
- [ ] 不做后台 cron 定时任务（巡检先提供手动触发接口，为后续留口）
- [ ] 不做待办/提醒的删除（只有完成和忽略两种终态）
- [ ] 不做移动端专门适配（沿用现有响应式即可）

---

*文档生成时间：2026-09-24*
*版本：v1.0*
