# 舞蹈服饰跨境电商ERP - 项目上下文

## 项目概览

面向舞蹈服饰类目的跨境电商 ERP 管理系统（第一期），包含系统管理、平台店铺管理、产品中心三大核心模块，以及完整部署交付能力。

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **数据库**: Supabase 云端 (沙箱) / 本地 PostgreSQL + PostgREST (本地部署)
- **缓存**: Redis (生产环境)

## 目录结构

```
├── Dockerfile              # 多阶段 Docker 构建
├── docker-compose.yml      # 应用+数据库+缓存编排
├── migrations/
│   ├── 001_init.sql        # 数据库初始化（建表 + 基础数据，全新部署用）
│   └── 002_schema_update.sql # 增量迁移（已有部署升级用，安全可重复执行）
├── scripts/
│   ├── install.sh           # 一键部署
│   ├── backup.sh            # 数据备份
│   └── update.sh            # 版本更新
├── .env.example            # 环境变量模板
├── src/
│   ├── app/
│   │   ├── (app)/           # 应用页面（带 Sidebar 布局）
│   │   │   ├── dashboard/   # 工作台（以"我的事"为中心）
│   │   │   ├── system/      # 系统管理（公司/品牌/用户/角色/包装盒）
│   │   │   ├── platform/    # 平台店铺管理
│   │   │   ├── products/    # 产品中心
│   │   │   ├── fba-shipments/ # FBA 发货管理
│   │   │   ├── todos/       # 待办列表页
│   │   │   └── reminders/   # 提醒列表页
│   │   └── api/             # API 路由
│   │       ├── companies/   # 公司主体 CRUD
│   │       ├── brands/      # 品牌 CRUD
│   │       ├── users/       # 用户 CRUD
│   │       ├── roles/       # 角色 CRUD
│   │       ├── menus/       # 菜单树
│   │       ├── platforms/   # 平台 CRUD
│   │       ├── stores/      # 店铺 CRUD
│   │       ├── products/    # 产品 + 同步
│   │       ├── store-products/  # 店铺产品 + 批量
│   │       ├── currencies/  # 币种 CRUD
│   │       ├── exchange-rates/ # 汇率 CRUD + 导入
│   │       ├── materials/   # 素材 CRUD
│   │       ├── pricing-rules/ # 定价规则 + 模拟 + 应用
│   │       ├── package-boxes/ # 包装盒 CRUD
│   │       ├── todos/        # 待办 CRUD + 完成/忽略
│   │       ├── reminders/    # 提醒 CRUD + 已读
│   │       ├── workbench/    # 工作台汇总
│   │       └── system/checks/ # 系统巡检
│   ├── components/
│   │   ├── ui/              # shadcn/ui 组件
│   │   └── layout/          # 布局组件 (AppLayout/AppSidebar/DataTable/FloatingDock/TodoActionDialog)
│   ├── hooks/
│   │   └── use-api.ts       # 数据请求 Hook
│   ├── lib/
│   │   ├── types.ts         # 全局类型定义
│   │   ├── api.ts           # API 响应工具
│   │   ├── utils.ts         # 通用工具 (cn, formatDateTime)
│   │   ├── auth.ts          # 认证工具 (getCurrentUserId, getUserStoreIds)
│   │   ├── todo-service.ts  # 待办/提醒服务层 (createTodo, completeTodosBySource, createReminder)
│   │   ├── fba-utils.ts     # FBA 工具 (generateShipmentNo)
│   │   └── mid-platform-auth.ts # 数据中台 OAuth2 认证
│   └── storage/
│       └── database/
│           ├── shared/schema.ts      # 数据库 Schema
│           └── supabase-client.ts    # Supabase 客户端
├── next.config.ts
├── package.json
└── tsconfig.json
```

## 核心数据模型

| 表名 | 说明 | 关键关联 |
|------|------|---------|
| companies | 公司主体 | brands, stores, pricing_rules |
| brands | 品牌 | companies (多对一) |
| sys_users | 用户 | user_stores (多对多店铺) |
| user_stores | 用户-店铺关联 | 数据权限基于店铺 |
| roles | 角色 | company_id (数据隔离) |
| role_menus | 角色-菜单 | RBAC 菜单权限 |
| user_roles | 用户-角色 | RBAC 用户权限 |
| platforms | 平台 | 预置 7 个跨境电商平台 |
| stores | 店铺 | company + brand + platform |
| products | 产品 | 中台同步只读, brand 关联 |
| store_products | 店铺产品 | store + product, 上架管理 |
| product_variants | 产品规格 | product (多对一), 中台同步 |
| shop_product_variants | 店铺产品规格 | store_product + product_variant, 独立定价 |
| sync_logs | 同步日志 | 中台同步记录 |
| currencies | 币种 | 预置 10 种常见货币 |
| exchange_rates | 汇率 | from/to currency, 自动换算 |
| materials | 素材 | 中台同步 + 本地覆盖 |
| pricing_rules | 定价规则 | 4种类型: cost_plus/fixed_margin/tiered/competitor |
| price_simulations | 价格模拟 | 模拟结果 + 批量应用 |
| package_boxes | 包装盒 | 品牌+尺寸管理, store_products 关联 |
| todos | 待办 | user_id, form/confirm/link 类型, source 幂等+自动完成 |
| reminders | 提醒 | user_id, source 去重, 已读管理 |

## 包管理规范

**仅允许使用 pnpm**，**严禁使用 npm 或 yarn**。
- 安装依赖：`pnpm add <package>`
- 安装所有依赖：`pnpm install`

## 开发规范

### 编码规范
- TypeScript `strict` 模式，禁止隐式 `any` 和 `as any`
- 函数参数、返回值、事件对象必须有明确类型
- 前端组件统一 `'use client'` 指令
- API 路由统一使用 `getSupabaseClient()` 获取数据库客户端
- 所有 API 响应使用 `successResponse` / `errorResponse` 工具函数

### API 路由规范
- 列表接口: `GET /api/{resource}` - 支持 search/page/pageSize/筛选
- 详情接口: `GET /api/{resource}/[id]`
- 创建接口: `POST /api/{resource}`
- 更新接口: `PUT /api/{resource}/[id]`
- 删除接口: `DELETE /api/{resource}/[id]`

### Supabase 使用规范
- 使用 `getSupabaseClient()` 获取 service_role_key 客户端
- 检查 `{ data, error }` 返回，error 时抛出
- 表名/字段名使用 snake_case
- RLS 已启用但使用 service_role_key 绕过
- **双环境自动适配**：`supabase-client.ts` 中的 `createPathRewriteFetch()` 自动检测 URL 模式，本地 PostgREST 移除 `/rest/v1/` 前缀，云端 Supabase 保持不变，API 路由代码无需任何修改

### 部署规范
- Docker 多阶段构建: deps -> builder -> runner
- docker-compose 编排: app + redis + postgres + postgrest + db-init
- 部署脚本: `scripts/install.sh` (一键部署), `scripts/backup.sh` (备份), `scripts/update.sh` (更新)
- 数据库迁移: `migrations/001_init.sql` (首次启动自动执行), `migrations/002_schema_update.sql` (增量升级)
- 所有表 id 使用 VARCHAR(36) 而非 UUID 类型，支持字符串 ID (如 'c-default', 'u-admin')

### 本地部署架构（PostgREST）
- **沙箱环境**：直接连接云端 Supabase
- **本地部署**：PostgreSQL + PostgREST，无需修改任何 API 路由代码
- PostgREST 角色层级：`postgrest_auth` (登录角色, 固定密码 `postgrest_local_2024`) → 切换为 `anon` (只读) 或 `service_role` (完全访问, BYPASSRLS)
- JWT 认证：使用固定密钥 `dance-erp-postgrest-jwt-secret-2024-secure` 签名预生成令牌
- 代码自动检测：`supabase-client.ts` 检测 URL 包含 'postgrest'/'127.0.0.1'/'localhost' 且不包含 '.supabase.' 时启用本地模式

## 本地部署更新流程（重要）

> **用户工作流**：在另一个对话中提出需求并修改代码 → 回到此对话要求打包更新。
> 因此每次打包前**必须扫描整个工作空间**的文件变更，而非只看当前对话内容。

### 打包前检查清单（每次必做）

1. **扫描文件变更**：检查 `src/` 下所有文件的修改时间，识别哪些文件被其他对话修改过
   ```bash
   find src/ -name '*.ts' -o -name '*.tsx' | xargs ls -lt | head -30
   ```
2. **对比 Schema 变更**：对比 `src/storage/database/shared/schema.ts` 与 `migrations/` 目录
   - 如果 schema.ts 有字段变更（新增/重命名/删除），必须创建新的增量迁移脚本 `migrations/00X_xxx.sql`
   - 增量脚本规范：使用 `ALTER TABLE ADD COLUMN IF NOT EXISTS`、`DO $$ ... END $$` 条件重命名，安全可重复执行
   - 同时更新 `migrations/001_init.sql` 以保持全新部署的一致性
3. **验证代码**：通过 `test_run` 执行 ts-check + lint + 接口冒烟测试
4. **打包**：`tar czf public/dance-erp.tar.gz` 排除 node_modules/.next/.git 等

### 用户服务器更新步骤（每次打包后提供给用户）

用户服务器路径：`/opt/dance-erp`，容器前缀：`dance-erp-`

```bash
# 1. 备份数据库
cd /opt/dance-erp
mkdir -p backups
docker exec dance-erp-postgres pg_dump -U erp_admin dance_erp > backups/backup_$(date +%Y%m%d_%H%M%S).sql

# 2. 停止容器
docker compose down

# 3. 下载并覆盖代码
curl -o dance-erp.tar.gz "<下载地址>"
tar xzf dance-erp.tar.gz -C /opt/dance-erp/

# 4. 执行增量迁移（如有新的迁移脚本）
docker compose up -d postgres
sleep 3
docker exec -i dance-erp-postgres psql -U erp_admin -d dance_erp < /opt/dance-erp/migrations/00X_xxx.sql

# 5. 重建并启动
docker compose up -d --build

# 6. 验证数据
docker exec dance-erp-postgres psql -U erp_admin -d dance_erp -c "SELECT 'companies' t, COUNT(*) FROM companies UNION ALL SELECT 'users', COUNT(*) FROM sys_users UNION ALL SELECT 'roles', COUNT(*) FROM roles UNION ALL SELECT 'menus', COUNT(*) FROM menus;"
```

### 增量迁移脚本规范
- 文件命名：`00X_描述.sql`（X 为序号）
- 使用 `IF NOT EXISTS` / `DO $$ ... END $$` 确保可重复执行
- 只做 `ALTER TABLE ADD COLUMN` / `RENAME COLUMN`，禁止 `DROP TABLE`
- 迁移末尾重新授权 PostgREST 角色：`GRANT` + `ALTER DEFAULT PRIVILEGES`
- 如有主键冲突（如 role_menus 已有联合主键），跳过不影响功能

## UI 设计与组件规范

- shadcn/ui 组件位于 `src/components/ui/`
- 自定义布局组件: `src/components/layout/` (AppLayout, AppSidebar, DataTable)
- 数据表格组件 `DataTable` 封装了搜索/筛选/分页/状态徽章
