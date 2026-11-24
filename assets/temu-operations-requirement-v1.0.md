# Temu 运营模块需求文档（整合进 Dance ERP）

> **⚠️ 重要提示**
> - 本文档将《Temu 全托管双店经营管理系统-功能需求文档》整合进现有 Dance ERP，**非独立系统**
> - **不新建用户/角色/权限体系**：全部复用现有 RBAC（角色-菜单、数据范围）与 `user_stores` 用户-店铺关联
> - 落地位置：**一级菜单「发货中心」**（由现有「FBA 发货管理」更名），其下新增二级菜单 **「Temu 运营」**（`/temu`），原 FBA 发货页成为同级的「FBA 发货」二级菜单
> - 技术栈：Next.js 16 App Router + TypeScript (strict) + shadcn/ui + Tailwind CSS v4 + Supabase（云端/本地 PostgREST 双环境）+ pnpm
> - API 响应统一 `ok / fail / paginate`，数据库统一 `getSupabaseClient()`
> - 配置类数据（阈值/权重/日历）统一存入**已有的 `system_configs` 表**（key-value），不新建配置表

---

## 一、现有系统集成映射（核心原则：不重复建设）

| 原独立系统方案 | 整合后复用现有 |
|---------------|----------------|
| 独立用户体系 + 三类角色 | 现有 `sys_users` / `sys_roles` / `sys_user_roles` / `sys_role_menus`。成人店/儿童店**店长 = 现有用户账号**，通过 `user_stores` 关联各自店铺即天然实现"仅见本店" |
| 运营主管（管理员） | 现有 admin 角色（或数据范围 = all 的角色） |
| 财务（只读） | 现有菜单级权限：财务角色只分配「Temu 运营」菜单的只读 Tab（看板/报表），不分配填报/异常/审批相关菜单入口，接口侧同时校验写操作权限 |
| 店铺建模 | 在现有 `stores` 表新增两个店铺：Temu-成人店、Temu-儿童店（平台 = Temu，currency = CNY），品牌/公司归属按实际填写 |
| 数据隔离 | 现有 `user_stores` + API 层校验（与 fba-shipments 完全同一套模式） |
| 异常通知（2 小时触达主管） | 复用现有**待办与提醒模块**：P1 级异常 → `createReminder` + `createTodo` 发给主管；P2 → `createReminder`；提醒的"申请中/待处理"由悬浮工具栏角标天然呈现 |
| 系统巡检 | 自动预警接入现有 `POST /api/system/checks/run` 巡检框架，新增 Temu 检查项 |
| Excel 导入导出 / 文件上传 | 复用 SheetJS 与 `/api/upload` |
| SKU 与产品库 | **不独立建档**。Temu SKU 本体 = 「店铺产品」（store_products / shop_product_variants）页已配置好的映射，与全系统"店铺上架中台产品"逻辑完全一致；本模块只在映射之上维护 Temu 特有扩展字段（供货价、业务状态、证书有效期等） |

**分期（沿用原文档思路）：**
- **一期（本开发批次）**：F1 数据采集（SKU 主数据 + 店铺周度填报 + SKU 周度导入）、F2 经营看板、F3 异常预警与升级、配置中心（阈值）
- **二期**：F4 审批红线流、F5 绩效考核打分、F6 跨店 SKU 查重
- **三期**：F7 品类日历与备货节奏、Temu 后台 API 自动取数、移动端看板

---

## 二、菜单与页面结构

```
发货中心（一级，原 FBA 发货管理 更名）
├── FBA 发货            （现有，/fba-shipments）
└── Temu 运营           （新增，/temu，页面内 Tab 切换）
     ├── 经营看板        （默认 Tab，F2）
     ├── 周度填报        （F1）
     ├── SKU 主数据      （F1）
     ├── SKU 周度数据    （F1）
     ├── 异常预警        （F3）
     ├── 审批中心        （二期，F4）
     ├── 绩效考核        （二期，F5）
     ├── 查重中心        （二期，F6）
     └── 品类日历        （三期，F7）
```

- Tab 状态同步 URL query（`/temu?tab=dashboard`），便于菜单/待办跳转直达
- 菜单初始化入 `menus` 表（一级改名称、新增二级），admin 角色分配；菜单权限即"财务只读"的实现载体（财务角色的角色-菜单只挂 Temu 运营，页内对无写权限的 Tab 隐藏入口，服务端写接口校验角色）

---

## 三、数据模型（新表 4 张 + 配置走 system_configs）

### 3.1 temu_sku_ext —— Temu SKU 扩展信息（F1）

**SKU 本体不建表**：Temu SKU = `shop_product_variants`（店铺产品页已建立的映射），其出现条件是：**所属店铺的平台为 Temu**。本表只存映射之上的 Temu 特有字段，1:1 关联规格：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | varchar(36) PK | gen_random_uuid() |
| shop_product_variant_id | varchar(36) | **唯一**，FK → shop_product_variants.id；即"一个店铺规格一份扩展" |
| supply_price | numeric(12,2) | 供货价（全托管结算供货价；不等于对外售价） |
| biz_status | varchar(20) | on_sale / out_of_stock / slow_moving / clearance（在售/断货/滞销/清货）；默认 on_sale |
| first_order_date | date | 首单日期（库龄计算基准） |
| cert_expires_at | date | 证书有效期；**儿童店规格必填**（服务端校验） |
| is_set / set_count | bool / int | 是否套装 / 套装件数 |
| title_keywords | varchar(300) | 标题关键词（查重用，默认回填产品名，可改） |
| category | varchar(100) | 二级类目 |
| created_at / updated_at / created_by | | |

冗余说明：款号 = `products.sku`、Temu SKU = `shop_product_variants.shop_sku`、品名 = `products.name`、尺码/颜色 = `product_variants.attributes`，均**实时联查，不冗余存储**；采购成本 = `products.cost_price`。

唯一约束：`shop_product_variant_id`；索引：`(biz_status)`、`(cert_expires_at)`。

### 3.2 temu_weekly_reports —— 店铺周度数据（F1）

对应原 5.1 全部字段 + 流程字段：

| 字段 | 说明 |
|------|------|
| id / store_id / week_start(date，周一) | 唯一约束 `(store_id, week_start)` |
| settlement_amount | 供货结算金额 |
| purchase_cost | 采购成本 |
| freight_cost | 头程物流费用 |
| packaging_cost | 包材费用 |
| penalty_stockout / penalty_delay / penalty_quality / penalty_ip | 罚款四分项（缺货/发货延迟/质量/侵权扣款） |
| received_amount | 回款金额 |
| on_sale_sku_count / out_of_stock_sku_count / active_sku_count | 在售 / 断货 / 有动销 SKU 数 |
| inventory_amount / slow_moving_amount | 期末库存金额 / 滞销库存金额 |
| new_submitted_count / approved_count | 上新提报数 / 审版通过数 |
| fluct_notes | 波动说明（触发波动校验时必填） |
| status | draft（暂存）/ submitted（已提交锁定）；提交后不可修改 |
| submitted_at | |

### 3.3 temu_sku_weekly —— SKU 周度数据（F1，Excel 导入）

| 字段 | 说明 |
|------|------|
| spv_id（→ temu_sku_ext.shop_product_variant_id）/ store_id(冗余) / week_start | 唯一约束 `(spv_id, week_start)` |
| weekly_sales | 周销量 |
| stock_qty | 期末库存 |
| stock_age_days | 库龄 |

导入模板列：`店铺 | Temu SKU | 周起始日期(YYYY-MM-DD) | 周销量 | 期末库存 | 库龄`；按 `店铺 + Temu SKU` 匹配 `shop_product_variants`（平台须为 Temu），匹配失败计入未匹配记录（复用现有导入记录模式，写 `import_logs`）。

### 3.4 temu_exceptions —— 异常单（F3）

| 字段 | 说明 |
|------|------|
| exception_no | 单号（EX-日期-序号） |
| store_id / level(P1/P2/P3) / type | 类型枚举见 6.2 |
| spv_id（可空）/ amount | 关联 SKU（选择器从 Temu 平台店铺已映射规格中搜索）/ 涉及金额 |
| occurred_at / description / attachment_urls(jsonb) | 发生时间 / 描述 / 截图（复用 /api/upload） |
| source | manual（店长上报）/ auto（系统自动生成） |
| status | pending（待处理）→ processing（处理中）→ closed（已关闭） |
| handle_plan / handle_result | 处理方案 / 处理结果（关闭时必填） |
| closed_by / closed_at | 关闭需主管确认（非 admin 不可关闭自己店的单？——规则：**关闭操作仅 admin**） |
| supervisor_comment | 主管批示（可空） |

### 3.5 system_configs 新增配置项（key → JSON）

| key | 内容 |
|-----|------|
| temu.thresholds | 罚款占毛利比阈值、单笔罚款提醒阈值、滞销库龄天数(60)、证书临期提醒天数(60/30)、大额备货/清货/申诉等红线阈值（F4 默认值） |
| temu.kpi_weights | 成人店/儿童店两套考核权重（F5 默认值，见第十节） |
| temu.size_boundary | 码段边界规则：≥150cm 或 teen 码归成人店（F6） |
| temu.calendar | 品类日历节点（F7，三期） |

---

## 四、F1 数据填报与采集

### 4.1 SKU 主数据（Tab：SKU 主数据）= 映射视图 + 扩展字段维护

**数据来源（重要）**：本页**没有"新建 SKU"**。列表数据来自 `shop_product_variants` join `store_products` → `stores`（**平台 = Temu**）→ `product_variants` → `products`——即「店铺产品」页已为 Temu 店铺配置好映射的规格。新 SKU 进入本页的唯一路径：**先到店铺产品页完成上架/映射**。

- 列表（按店铺隔离，非 admin 仅本店）：

| 列 | 来源 |
|----|------|
| Temu SKU | shop_product_variants.shop_sku |
| 款号 / 品名 | products.sku / name |
| 类目 / 标题关键词 | 扩展字段（可编辑） |
| 套装 | is_set / set_count（可编辑） |
| 尺码 / 颜色 | product_variants.attributes |
| 供货价 | supply_price（可编辑） |
| 采购成本 | products.cost_price（只读） |
| 状态 | biz_status 徽章：在售绿/断货红/滞销黄/清货灰（可编辑+批量改） |
| 证书有效期 | cert_expires_at（可编辑；临期 ≤60 天黄色高亮） |

- **初始化/编辑**：页内"编辑扩展信息"弹窗，仅维护本模块扩展字段；**Temu SKU（shop_sku）与关联产品不可在此修改**（去「店铺产品」页改，保持单一数据源）。初始化时机：列表联查扩展表，`temu_sku_ext` 无记录时该行显示"待完善"，点击编辑即创建扩展记录并回显产品信息
- 儿童店规格保存时服务端强制校验 `cert_expires_at` 必填
- **Excel 批量维护扩展字段**：模板 `店铺 | Temu SKU | 供货价 | 状态 | 首单日期 | 证书有效期 | 是否套装 | 套装件数 | 标题关键词 | 类目`——**仅更新扩展字段，不创建映射**；匹配的规格不存在于 Temu 店铺映射时计入未匹配（写 `import_logs`）
- 批量状态修改：勾选后批量改为 断货/滞销/清货/在售（仅改扩展表）

### 4.2 店铺周度填报（Tab：周度填报）

- 按"自然周"填报：选择周（默认上一自然周，周一~周日），一店一周一单，`store_id + week_start` 唯一
- 表单布局：金额区（5.1 前 10 项）/ SKU 结构区（在售、断货、有动销、期末库存金额、滞销库存金额）/ 上新区（提报数、通过数）
- **暂存与提交**：暂存 = draft 可反复改；提交 = submitted 锁定，不可再改（本期不做驳回/回退流程，如发现填报错误，下期以更正单方式处理，见明确不做）
- **校验**（服务端，全部通过才可提交）：
  1. 必填校验（金额类允许 0，不可空）
  2. 金额不能为负
  3. **波动校验**：与上一周已提交数据比较，任一金额字段环比波动 > ±50% → 该字段标黄，且 `fluct_notes` 必填
- **截止与催办**：每周一 18:00 未提交 → 系统自动给店长建 todo（「上周周报待提交」）+ reminder；逾期记录入表，供 F5"数据填报及时性"考核取数
- 一键复制上周：暂存态可复制上一周已提交数据到当前表单后修改

### 4.3 SKU 周度数据导入（Tab：SKU 周度数据）

- 见 3.3 模板；列表按周筛选、按 SKU 搜索；重复导入覆盖当周数据（同 spv_id + week_start 唯一）

---

## 五、F2 经营看板（Tab：经营看板，默认页）

数据源：周度填报（已提交）+ SKU 周度数据 + Temu SKU 扩展（供货价）+ 产品成本（products.cost_price）。**指标口径严格按下表，禁止各店自行解释；看板每个指标提供口径 tooltip 说明**。

| 指标 | 公式 |
|------|------|
| 毛利额 | 供货结算金额 − 采购成本 − 头程物流费用 − 包材费用 |
| 毛利率 | 毛利额 ÷ 供货结算金额（店铺/类目/SKU 三层可钻取） |
| 目标达成率 | 实际毛利额 ÷ 月度目标毛利额（目标在配置中心按店按月维护；**两店横向对比唯一口径**） |
| 罚款总额 | 四个罚款分项之和（分项在看板单列展示） |
| 罚款占毛利比 | 罚款总额 ÷ 毛利额（反向，超阈值标红） |
| 断货率 | 断货SKU数 ÷ 在售SKU数 |
| 动销率 | 有动销SKU数 ÷ 在售SKU数 |
| 库存周转天数 | 平均库存金额 ÷ 本期销售成本 × 本期天数 |
| 滞销占比 | 滞销库存金额 ÷ 期末库存金额 |
| 上新通过率 | 审版通过数 ÷ 上新提报数 |

**区块：**
1. **双店对比**：两店核心指标同屏（本周值、环比箭头、月度目标达成率进度条）
2. **单店趋势**：近 12 周折线（毛利额、罚款占毛利比、断货率、动销率、库存周转天数），可切换店铺
3. **盈利排名**：按毛利额 / 毛利率 / 罚款金额 / 滞销金额排序的 SKU TOP 表，下钻 SKU 明细（其周度销量/库存走势）
4. **预警标记**：超阈值指标标红，阈值读 `system_configs.temu.thresholds`

---

## 六、F3 异常预警与升级（Tab：异常预警）

### 6.1 异常上报（店长）

字段：异常类型、关联 SKU（搜索器从 Temu 平台店铺已映射规格中选择）、涉及金额、发生时间、问题描述、附件截图（可多张，`/api/upload`）。提交后生成异常单。

### 6.2 分级与通知（复用待办/提醒服务层）

| 等级 | 类型 | 通知时限 | 系统实现 |
|------|------|---------|---------|
| P1 | 侵权预警、律师函、资金冻结、店铺限流/绩效分异常、重大质量事故 | 2 小时内触达主管 | 提交时即 `createReminder`（主管，标题含[P1]）+ `createTodo`（link 到异常详情） |
| P2 | 爆款断货、单笔罚款超阈值、质检不合格批次 | 当日 | `createReminder` 给主管 |
| P3 | 证书临期、滞销预警、数据异常波动 | 并入周报 | 不单独通知，周报汇总区块展示 |

### 6.3 处理闭环

状态流转：待处理 → 处理中 → 已关闭。处理方案（转处理中时填）、处理结果（关闭时填）必填；**关闭操作仅 admin**（主管确认）；主管可写批示。全程留痕（状态变更历史 jsonb 或冗余字段）。

### 6.4 系统自动预警（接入现有巡检）

在 `POST /api/system/checks/run` 新增 Temu 检查项，命中自动生成 `source=auto` 异常单（同类型同 SKU 未关闭的单去重，复用 todo-service 幂等模式）：

| 检查项 | 规则 |
|--------|------|
| SKU 断货 | temu_sku_weekly 最新周库存 = 0 且扩展表 biz_status = on_sale |
| 儿童店证书临期 | cert_expires_at − 今天 ≤ 60 天（P3，≤30 天升 P2） |
| 滞销预警 | 库龄 > 60 天且近 4 周无销量 |
| 罚款占比 | 店铺最近已提交周报的罚款占毛利比 > 阈值 |

---

## 七、F4 审批红线流（二期，Tab：审批中心）

- 红线事项（阈值读配置，默认）：

| 事项 | 默认触发条件 |
|------|-------------|
| 大额备货 | 单 SKU 单次备货金额 ≥ 3 万 或 数量 ≥ 5000 件 |
| 套装首单备货 | 同品类单件款阈值的 50% |
| 清货降价 | 供货价下调 > 15% 或单次清货金额 ≥ 2 万 |
| 疑似侵权款处理 | 全部，不设阈值 |
| 证书临期类目继续销售 | 证书到期前 30 天 |
| 罚款申诉 | 单笔罚款 ≥ 5000 元 |

- 触发方式：SKU 主数据页对规格发起「备货申请」操作，录入备货金额/数量（可填在扩展信息或独立申请表单），系统按阈值判断是否生成审批单；审批通过后才可将申请标记「已执行」
- 状态机：待审批 → 已通过/已驳回 →（通过后）已执行/未执行；驳回须改后重提，驳回理由必填；申请内容、审批意见、时间、执行结果全程留痕，支持按事项/店铺/时间检索
- 审批操作仅 admin；通过后给发起店长发 reminder

---

## 八、F5 绩效考核打分（二期，Tab：绩效考核）

- **月度自动算分**：每月 1 日对上月已提交周报齐全的店铺自动计算（也可手动触发重算）
- **差异化权重**（存 `system_configs.temu.kpi_weights`，可调）：

| 指标 | 成人店 | 儿童店 | 计分方式 |
|------|--------|--------|---------|
| 毛利额达成率 | 30 | 25 | 达成率×权重，封顶 120% |
| 罚款占毛利比 | 20 | 25 | 反向计分，达标满分，超阈值阶梯扣分 |
| 断货率 | 15 | 15 | 反向计分 |
| 动销率 | 10 | 10 | 达标计分 |
| 库存周转天数 | 10 | 10 | 反向计分 |
| 上新通过率 | 10 | 5 | 达成率计分 |
| 数据填报及时性 | 5 | 10 | 逾期一次扣 2 分 |
| 合计 | 100 | 100 | |

- **一票否决**：侵权资金冻结 / 认证造假 / 重大质量事故 / 瞒报迟报 P1 异常 → 当期总分 0 并标注原因
- **定性调整**：admin 可 ±10 分内调整，理由必填留痕
- 展示：两店月度得分对比（以目标达成率呈现，不直接比绝对金额）、各项得分明细、否决项标注、调整记录
- 报表：月度考核评分表导出 Excel（R-3）

---

## 九、F6 跨店 SKU 查重（二期，Tab：查重中心）

- **建档/上新强制查重**：在店铺产品页为 Temu 店铺建立映射时触发（钩子），按款号（products.sku）精确 + 标题关键词模糊（ilike）比对**两店**全部已映射规格（含在途状态），命中即中断流程，转「疑似重复待确认队列」，admin 确认归属（归成人店/儿童店/独立两款）后方可继续
- 码段边界规则：≥150cm 或 teen 码默认归成人店（规则读 `system_configs.temu.size_boundary`），建档时自动提示归属店铺，不一致需确认
- 图片相似度比对：三期增强（一期不做，见明确不做）

---

## 十、F7 品类日历与备货节奏（三期，Tab：品类日历）

- 内置节点（可增删）：舞蹈比赛季（1-3 月，前一年 11 月完成备货）、Recital 演出季（4-6 月，3 月底完成）、秋季返校季（8-9 月，6-7 月完成）、圣诞演出季+黑五（10-12 月，8-9 月完成）
- 倒推提醒：节点前 8-10 周自动生成上品/备货任务 → 给对应店长建 todo
- 备货计划超阈值自动关联 F4 审批流

---

## 十一、API 设计（一期）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/temu/skus` | SKU 列表（联查：Temu 平台店铺映射 + 扩展字段；支持店铺/状态/搜索筛选） |
| POST | `/api/temu/skus/[spvId]/ext` | 创建/更新该规格的扩展信息（upsert；儿童店校验证书有效期） |
| POST | `/api/temu/skus/ext-import` | Excel 批量更新扩展字段（写 import_logs） |
| POST | `/api/temu/skus/batch-status` | 批量状态修改（扩展表 biz_status） |
| GET/POST | `/api/temu/weekly-reports` | 周报列表（按店隔离）/新增（暂存） |
| GET/PUT | `/api/temu/weekly-reports/[id]` | 详情/修改（仅 draft 可改，submitted 锁定） |
| POST | `/api/temu/weekly-reports/[id]/submit` | 提交（服务端全量校验，锁定） |
| POST | `/api/temu/weekly-reports/[id]/copy-last` | 复制上周 |
| GET/POST | `/api/temu/sku-weekly` | SKU 周度列表/Excel 导入 |
| GET/POST | `/api/temu/exceptions` | 异常单列表（按店隔离，admin 看全部）/上报 |
| GET/PUT | `/api/temu/exceptions/[id]` | 详情/更新（转处理中） |
| POST | `/api/temu/exceptions/[id]/close` | admin 关闭（方案+结果必填校验） |
| GET | `/api/temu/dashboard` | 看板聚合（双店对比/趋势/排名，见第五节口径） |
| GET/PUT | `/api/temu/config` | 阈值等配置读写（admin） |

**通用规则**：所有接口先 `getCurrentUserId` 401 校验；非 admin 按 `user_stores` 过滤 store_id（与 fba-shipments 同一模式）；儿童店证书有效期必填校验在 skus POST/PUT；周报提交校验服务端执行，前端提前做同款预检提升体验。

---

## 十二、开发顺序（一期）

1. 迁移脚本（4 张新表 + 配置项）+ types + 两个 Temu 店铺初始化数据
2. SKU 主数据：映射联查列表 + 扩展信息 upsert + Excel 扩展字段批量更新（含儿童店证书校验）
3. 周度填报：表单 + 校验 + 提交锁定 + 复制上周 + 催办 todo
4. SKU 周度导入（模板 + import_logs）
5. 经营看板聚合接口 + 页面
6. 异常单：上报/列表/流转/关闭 + 分级通知埋点 + 巡检 4 项
7. 菜单与角色分配（admin 全量；店长角色：发货中心-Temu 运营；财务角色：仅 Temu 运营，页内隐藏填报/异常/审批入口）
8. 全链路验证：店长填 SKU→导周度→填周报→提交→主管看板可见→店长报 P1 异常→主管收到待办+提醒→关闭闭环

---

## 十三、明确不做（本批次）

- [ ] 不做 F4 审批流 / F5 考核 / F6 查重 / F7 日历（二期三期按本文设计扩展，表结构和配置项已预留）
- [ ] 不做周度填报的驳回/回退流程：提交即定稿锁定；填报错误后续以「更正单」机制处理（与 F4 审批流一期设计）
- [ ] 不做主图相似度比对（三期评估；一期款号+标题已能覆盖验收"相同款号拦截率 100%"）
- [ ] **不做 Temu SKU 独立建档**：SKU 本体一律来自「店铺产品」页为 Temu 店铺建立的映射，本模块只维护扩展字段；修改 Temu SKU 或映射关系请回到店铺产品页
- [ ] 不对接 Temu 卖家后台 API（三期）
- [ ] 不做移动端（三期，现有响应式在手机浏览器可用即可）
- [ ] 周报金额不做多币种（全托管结算人民币，后续有需要再扩展）
- [ ] 不改造现有 FBA 发货功能（仅菜单更名+新增二级）

---

*文档生成时间：2026-11-24*
*版本：v1.0（整合 Dance ERP）*
