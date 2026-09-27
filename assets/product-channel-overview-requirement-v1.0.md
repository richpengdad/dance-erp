# 产品渠道总览需求文档

> **⚠️ 重要提示**
> - 本需求为「产品中心」新增功能：SPU 维度的跨平台/跨店铺铺货与售价总览
> - 基于现有 SKU 映射功能（`store_products` / `shop_product_variants`）做**只读聚合展示**，不改动现有映射逻辑
> - 技术栈：Next.js 16 App Router + TypeScript (strict) + shadcn/ui + Tailwind CSS v4 + Supabase（云端/本地 PostgREST 双环境自动适配）
> - 包管理：**仅允许 pnpm**
> - 数据库访问统一使用 `getSupabaseClient()`，API 响应统一使用 `successResponse` / `errorResponse`
> - 无新增业务表（纯读聚合），如缺索引仅做增量索引迁移

---

## 一、功能概述

### 1.1 背景与目标

目前已完成 SKU 映射（中台 SPU/SKU ↔ 各平台店铺 SKU），但数据散落在「店铺产品」页面（以店铺为视角），无法回答：

> **"这个产品（SPU）在哪些平台、哪些店铺卖？各卖什么价？整体铺货情况如何？"**

新增「产品渠道总览」功能，以 **SPU 为行、渠道为列**，一屏看清每个产品：

1. 铺货广度：上架了哪些平台 / 店铺，覆盖率多少
2. 售卖价格：各店铺售价（原币种展示 + 折算统一币种对比）
3. 宏观评估：估算毛利率区间、跨渠道价差预警、异常状态（同步失败等）

### 1.2 核心概念

| 概念 | 说明 |
|------|------|
| **SPU（产品）** | `products` 表，本功能的主视角 |
| **渠道** | 一个「平台 + 店铺」组合 = 一条 `store_products` 记录 |
| **渠道价格** | 该店铺产品下所有已启用规格的 `sale_price` 区间（min ~ max）；无规格价格时回退 `store_products.price` |
| **基准币种** | 页面可切换的统一折算币种（CNY / USD / EUR），由 `exchange_rates` 最新汇率折算 |
| **估算毛利率** | 仅扣采购成本的口径：`(折算售价 − 折算成本) / 折算成本`，页面上明确标注"估算" |

---

## 二、页面设计

### 2.1 入口与菜单

- 「产品中心」分组新增菜单项：**渠道总览**（`/products/channel-overview`），图标 `LayoutGrid`，放在「产品列表」之后
- 产品列表页（`/products/list`）每行操作列新增 **[渠道]** 按钮，点击跳 `/products/channel-overview?product_id={id}`（总览页自动定位并高亮该产品）

### 2.2 渠道总览页（主页面）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 渠道总览                                  基准币种: [人民币 ▼]          │
│ [平台 ▼] [店铺 ▼] [状态 ▼] [品牌 ▼]  [搜索 SKU/品名...]              │
├──────────────────────────────────────────────────────────────────────┤
│ ┌─ 产品卡片（网格排列，每行 3~4 张）─────────────────────────────┐   │
│ │ ┌────────────────────────────────────────────────────┐        │   │
│ │ │ [图] BL-LEO · 女款练功服              铺货 4/9 店    │        │   │
│ │ │      成本 ¥45.00 · 覆盖 3 平台 · 毛利率 198%~249% 估算│        │   │
│ │ │ ─────────────────────────────────────────────      │        │   │
│ │ │ 🅐 Amazon-US    $18.99~21.99  ≈¥136~157   ●已上架   │        │   │
│ │ │ 🅣 TikTok-UK    £16.99~18.99  ≈¥156~174   ●已上架   │        │   │
│ │ │ 🅢 Shopee-MY    RM69.90        ≈¥113        ○待上架   │        │   │
│ │ │ 🅐 Amazon-EU    €19.99         ≈¥155        ⚠同步失败 │        │   │
│ │ │                                         [展开明细 →] │        │   │
│ │ └────────────────────────────────────────────────────┘        │   │
│ │  ...（更多产品卡片）                                             │   │
│ └─────────────────────────────────────────────────────────────────┘   │
│ 分页 < 1 2 3 ... >                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

**产品卡片要素：**

| 元素 | 规则 |
|------|------|
| 产品图 | `products.images` 第一张，无图显示占位图标 |
| SKU / 品名 | `sku` + `name`，超长省略 |
| 成本 | `cost_price` + `cost_currency`（原样展示，不折算） |
| 铺货 | `已上架店铺数/有映射店铺总数`，含 `已上架(listed)` 计数 |
| 覆盖平台数 | 有映射的去重平台数 |
| 估算毛利率 | 全渠道折算售价与折算成本计算的区间（min~max），无成本价则不显示 |
| 渠道行 | 平台图标 + 店铺名 + 价格区间（原币）+ 折算价 + 状态徽章，每店一行，最多显示 4 行，超出折叠到明细 |
| 状态徽章 | ●已上架(listed) 绿 / ○待上架(pending) 灰 / ○已下架(unlisted) 灰 / ⚠异常(error) 红（悬停显示 `sync_error` 摘要） |
| 价差预警 | 同一产品跨渠道折算价 `价差比 = (max−min)/min > 20%` 时，卡片顶部显示黄色 `价差⚠` 徽章，悬停提示"最高价比最低价高 XX%" |
| [展开明细] | 打开右侧抽屉（2.3） |

**基准币种切换：** 页面右上角 Select（CNY / USD / EUR，默认 CNY），切换后全页折算价重新计算（前端重新请求接口，带 `base_currency` 参数）。折算失败（缺汇率）的渠道行显示 `≈—`，悬停提示"缺少 XXX→YYY 汇率，请到 产品中心-汇率 维护"。

### 2.3 渠道明细抽屉

点击卡片[展开明细]（或从总览表进入）打开右侧 Drawer（宽 720px）：

```
┌────────────────────────────────────────────┐
│ BL-LEO · 女款练功服 的渠道明细         [×] │
│ 成本 ¥45.00(CNY)  铺货 4/9  覆盖 3 平台     │
├────────────────────────────────────────────┤
│ 店铺            │状态 │价格区间(原币)      │折算(CNY)   │估算毛利率│操作   │
│─────────────────┼─────┼───────────────────┼────────────┼─────────┼────── │
│ 🅐 Amazon-US    │●上架│$18.99 ~ $21.99    │¥136 ~ ¥157 │198~249% │[查看] │
│ 🅣 TikTok-UK    │●上架│£16.99 ~ £18.99    │¥156 ~ ¥174 │216~247% │[查看] │
│ 🅢 Shopee-MY    │○待上架│RM69.90            │¥113        │151%     │[查看] │
│ 🅐 Amazon-EU    │⚠异常│€19.99             │¥155        │214%     │[查看] │
├────────────────────────────────────────────┤
│ ▼ SKU 级价格（选中店铺后展开）               │
│  店铺SKU    │中台SKU        │售价    │折算   │  │
│  k11-001    │BL-LEO-BLK-S   │$18.99  │¥136   │  │
│  k11-002    │BL-LEO-BLK-M   │$19.99  │¥143   │  │
│  ...                                        │
└────────────────────────────────────────────┘
```

**要求：**
- 表格按平台分组排序（同平台店铺相邻），行点击展开该店铺的 SKU 级价格列表
- 折算列与毛利率随页面基准币种联动
- [查看] → 新标签打开 `/products/store-products?store_id=xxx&search=xxx`（跳店铺产品页处理，本功能**不做编辑**）
- 无映射的店铺不显示（总览只看"有关系的"）；页底可放一行 muted 文案：`未映射店铺 5 家，可到店铺产品页建立映射`

---

## 三、数据口径（重要）

### 3.1 渠道价格区间

```typescript
// 某 store_product 的渠道价格
function channelPrice(sp: StoreProduct, variants: ShopProductVariant[]) {
  const prices = variants
    .filter(v => v.status === 'active' || v.status === 'pending')
    .map(v => Number(v.sale_price))
    .filter(p => p > 0);
  if (prices.length === 0 && Number(sp.price) > 0) {
    return { min: Number(sp.price), max: Number(sp.price), source: 'store_product' };
  }
  return { min: Math.min(...prices), max: Math.max(...prices), source: 'variants' };
}
```

> 说明：`shop_product_variants` 导入时 `sale_price` 默认为 0（见店铺产品导入需求），价格为 0/空的规格不参与区间计算。

### 3.2 汇率折算规则

```typescript
// 单请求内缓存，避免 N+1
const rateCache = new Map<string, number | null>();
async function getRate(from: string, to: string): Promise<number | null> {
  const key = `${from}->${to}`;
  if (rateCache.has(key)) return rateCache.get(key)!;
  const { data } = await getSupabaseClient()
    .from('exchange_rates')
    .select('rate')
    .eq('from_currency', from).eq('to_currency', to)
    .order('effective_date', { ascending: false })
    .limit(1).maybeSingle();
  const rate = data ? Number(data.rate) : null;
  rateCache.set(key, rate);
  return rate;
}

function convert(amount: number, from: string, base: string): number | null {
  if (from === base) return amount;
  const rate = await getRate(from, base);
  return rate === null ? null : round2(amount * rate);
}
```

规则：
- 取该货币对**最新 effective_date** 的一条汇率；不追溯历史（展示口径，非财务口径）
- 找不到汇率 → 折算结果为 `null`，UI 显示 `—` 并引导维护
- 成本价 `cost_price`（`cost_currency`）也要折算到基准币后参与毛利率计算

### 3.3 估算毛利率（明确口径）

```
折算成本 = convert(cost_price, cost_currency, base)
margin   = (折算售价 − 折算成本) / 折算成本 × 100%
```

- 全渠道毛利率 = 各渠道 min/max 售价分别计算后取总区间
- 页面上统一标注「**估算 · 仅扣采购成本**」，tooltip 说明"未含平台佣金、物流、广告等费用"
- `cost_price` 为空 → 不显示毛利率

### 3.4 铺货统计口径

| 指标 | 口径 |
|------|------|
| 有映射店铺总数 | `store_products` 中该 product_id 的记录数（全状态） |
| 已上架数 | 其中 `status = 'listed'` 的数量 |
| 覆盖平台数 | 关联 stores → platforms 去重计数 |
| 异常数 | `status = 'error'` 或 `sync_error` 非空的数量 |

---

## 四、API 设计

全部遵循现有 REST 规范。

### 4.1 渠道总览列表

`GET /api/products/channel-overview`

| 参数 | 说明 |
|------|------|
| base_currency | 基准币种，默认 CNY |
| platform_id / store_id / status / brand_id / company_id | 筛选，均可选 |
| search | SKU 或品名模糊 |
| page / pageSize | 分页，pageSize 默认 12（卡片网格） |

**返回：**

```jsonc
{
  "list": [
    {
      "id": "p-001", "sku": "BL-LEO", "name": "女款练功服", "image": "...",
      "cost_price": "45.00", "cost_currency": "CNY",
      "coverage": { "mapped_stores": 4, "listed_stores": 2, "platforms": 3, "error_stores": 1 },
      "margin_range": { "min": 198.0, "max": 249.0, "estimated": true },
      "price_spread_pct": 27.9,           // 跨渠道价差比 (max-min)/min，>20 触发预警；无折算数据为 null
      "channels": [
        {
          "store_product_id": "sp-1",
          "store_id": "s-1", "store_name": "Amazon-US",
          "platform_code": "amazon", "platform_name": "亚马逊", "platform_icon": "🅐",
          "status": "listed", "sync_error": null,
          "currency": "USD", "price_min": "18.99", "price_max": "21.99",
          "converted_min": 136.0, "converted_max": 157.0,   // 基准币；缺汇率为 null
          "variant_count": 3, "last_sync_at": "2026-09-24T10:00:00Z"
        }
      ]
    }
  ],
  "total": 86, "page": 1, "pageSize": 12,
  "meta": { "base_currency": "CNY", "missing_rates": [["GBP","CNY"]] }  // 本次请求缺汇率的货币对，前端可 toast 提示
}
```

**服务端实现要点（伪代码）：**

```typescript
async function getChannelOverview(query) {
  // 1. 查 products（带筛选分页）
  const { data: products } = await supabase.from('products')
    .select('id, sku, name, name_en, images, cost_price, cost_currency, status, brand_id, company_id')
    .order('updated_at', { ascending: false })
    .range(...);

  const pids = products.map(p => p.id);
  // 2. 批量查映射（in 查询，避免循环）
  const { data: sps } = await supabase.from('store_products')
    .select('id, store_id, product_id, price, currency, status, sync_error, last_sync_at, package_box_id')
    .in('product_id', pids);
  const spids = sps.map(s => s.id);
  const { data: spvs } = await supabase.from('shop_product_variants')
    .select('store_product_id, sale_price, status').in('store_product_id', spids);
  // 3. 批量查店铺+平台（in 查询）
  const { data: stores } = await supabase.from('stores')
    .select('id, name, platform_id, currency').in('id', storeIds);
  const { data: platforms } = await supabase.from('platforms').select('id, code, name, icon').in('id', platformIds);

  // 4. 内存聚合（价格区间、折算、毛利率、价差）——口径见第三节
  return aggregate(...);
}
```

### 4.2 单产品渠道明细

`GET /api/products/[id]/channels?base_currency=CNY`

返回该 SPU 的全部渠道 + 每个渠道下的 SKU 级价格明细（含 `shop_sku`、中台 `sku`、售价、折算），供抽屉展开用。

---

## 五、前端组件结构

```
src/
├── app/(app)/products/channel-overview/page.tsx     # 新增：总览页（客户端组件，卡片网格）
├── app/api/products/channel-overview/route.ts       # 新增
├── app/api/products/[id]/channels/route.ts          # 新增
└── components/product/
    ├── channel-overview-card.tsx                    # 产品卡片（含渠道行、价差徽章、展开入口）
    ├── channel-detail-drawer.tsx                    # 明细抽屉（含 SKU 级展开表格）
    └── price-spread-badge.tsx                       # 价差预警徽章（复用）
```

**复用现有组件：** `DataTable`（明细抽屉内表格）、`Badge`（状态徽章）、`Select`（基准币种）、平台图标沿用 `platforms.icon`（Lucide 名动态渲染）。

**基准币种切换：** 本页局部状态即可，不落库、不写用户偏好（明确不做）。

---

## 六、数据库相关

- **无新增表**，纯聚合查询
- 确认现有索引够用：
  - `store_products_product_id_idx`、`store_products_status_idx`（已有）
  - `shop_product_variants_store_product_id_idx`（已有）
  - `exchange_rates_from_to_idx` + `effective_date`（已有）
- 如实测 `store_products.in('product_id', pids)` 慢，可补充联合索引（开发时验证，非必须）：
  ```sql
  CREATE INDEX IF NOT EXISTS idx_store_products_product_status ON store_products(product_id, status);
  ```

---

## 七、开发顺序

1. **API 聚合层**：`channel-overview` 列表接口（含汇率缓存、折算、毛利率、价差计算）
2. **单产品渠道接口**：`[id]/channels`（含 SKU 级明细）
3. **总览页框架**：筛选栏 + 基准币种切换 + 卡片网格 + 分页
4. **产品卡片组件**：渠道行、状态徽章、价差预警、毛利率展示
5. **明细抽屉**：店铺表格 + SKU 级展开 + 跳转店铺产品页
6. **菜单与入口**：menus 初始化（渠道总览）、产品列表[渠道]按钮、支持 `?product_id=` 定位高亮
7. **验证**：多币种店铺数据下核对折算与毛利率口径；缺汇率场景 UI；价差预警阈值场景

---

## 八、明确不做

- [ ] 不做价格/映射的**编辑**（本功能只读，操作跳店铺产品页）
- [ ] 不做真实利润计算（无佣金/物流/广告数据，毛利率仅为"仅扣采购成本"的估算口径）
- [ ] 不做历史价格曲线与改价记录（无历史快照数据）
- [ ] 不做销量/库存数据展示（订单与库存模块尚未建设）
- [ ] 不做基准币种用户偏好持久化（每次默认 CNY）
- [ ] 不做无汇率时的自动补录（仅提示引导）
- [ ] 不改 `pricing-rules` 定价引擎逻辑（本功能与定价模块互不依赖）

---

*文档生成时间：2026-09-27*
*版本：v1.0*
