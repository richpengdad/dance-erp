# 舞蹈服饰跨境电商ERP - 项目上下文

## 项目概览

面向舞蹈服饰类目的跨境电商 ERP 管理系统（第一期），包含系统管理、平台店铺管理、产品中心三大核心模块，以及完整部署交付能力。

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **数据库**: Supabase (PostgreSQL)
- **缓存**: Redis (生产环境)

## 目录结构

```
├── Dockerfile              # 多阶段 Docker 构建
├── docker-compose.yml      # 应用+数据库+缓存编排
├── migrations/
│   └── 001_init.sql        # 数据库迁移与基础数据
├── scripts/
│   ├── install.sh           # 一键部署
│   ├── backup.sh            # 数据备份
│   └── update.sh            # 版本更新
├── .env.example            # 环境变量模板
├── src/
│   ├── app/
│   │   ├── (app)/           # 应用页面（带 Sidebar 布局）
│   │   │   ├── dashboard/   # 工作台
│   │   │   ├── system/      # 系统管理（公司/品牌/用户/角色）
│   │   │   ├── platform/    # 平台店铺管理
│   │   │   └── products/    # 产品中心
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
│   │       └── pricing-rules/ # 定价规则 + 模拟 + 应用
│   ├── components/
│   │   ├── ui/              # shadcn/ui 组件
│   │   └── layout/          # 布局组件 (AppLayout/AppSidebar/DataTable)
│   ├── hooks/
│   │   └── use-api.ts       # 数据请求 Hook
│   ├── lib/
│   │   ├── types.ts         # 全局类型定义
│   │   ├── api.ts           # API 响应工具
│   │   └── utils.ts         # 通用工具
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
| sys_users | 用户 | user_companies (多对多公司) |
| user_companies | 用户-公司关联 | is_default 标记默认公司 |
| roles | 角色 | company_id (数据隔离) |
| role_menus | 角色-菜单 | RBAC 菜单权限 |
| user_roles | 用户-角色 | RBAC 用户权限 |
| platforms | 平台 | 预置 7 个跨境电商平台 |
| stores | 店铺 | company + brand + platform |
| products | 产品 | 中台同步, brand 关联 |
| store_products | 店铺产品 | store + product, 批量铺货/改价 |
| currencies | 币种 | 预置 10 种常见货币 |
| exchange_rates | 汇率 | from/to currency, 自动换算 |
| materials | 素材 | 中台同步 + 本地覆盖 |
| pricing_rules | 定价规则 | 4种类型: cost_plus/fixed_margin/tiered/competitor |
| price_simulations | 价格模拟 | 模拟结果 + 批量应用 |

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

### 部署规范
- Docker 多阶段构建: deps -> builder -> runner
- docker-compose 编排: app + redis + postgres
- 部署脚本: `scripts/install.sh` (一键部署), `scripts/backup.sh` (备份), `scripts/update.sh` (更新)
- 数据库迁移: `migrations/001_init.sql` (首次启动自动执行)

## UI 设计与组件规范

- shadcn/ui 组件位于 `src/components/ui/`
- 自定义布局组件: `src/components/layout/` (AppLayout, AppSidebar, DataTable)
- 数据表格组件 `DataTable` 封装了搜索/筛选/分页/状态徽章
