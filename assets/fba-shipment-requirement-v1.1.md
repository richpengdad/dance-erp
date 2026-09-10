# FBA 发货管理模块需求文档

> **⚠️ 重要提示**
> - 本期不做 Amazon/聚水潭 API 对接，只做 Excel 导入和生成
> - 技术栈：Next.js 15 App Router + TypeScript + Drizzle ORM + Supabase

---

## 一、系统菜单配置

在系统侧边栏导航中新增一级菜单「发货中心」，包含子菜单「FBA 发货」。

### 菜单结构

```
现有菜单：
├── 首页
├── 产品管理
│   ├── 产品列表
│   ├── 店铺产品
│   └── ...
├── 店铺管理
├── 发货中心        ← 新增一级菜单
│   └── FBA 发货    ← 新增子菜单（指向 /fba-shipments）
└── 系统设置
```

### 菜单配置详情

| 属性 | 值 |
|------|-----|
| **菜单编码** | `shipping_center` |
| **菜单名称** | `发货中心` |
| **图标** | `Truck`（或系统内对应的物流/发货图标） |
| **排序** | 放在「店铺管理」之后、「系统设置」之前 |
| **权限标识** | `shipping_center:read` |

### 子菜单配置

| 属性 | 值 |
|------|-----|
| **菜单编码** | `fba_shipment` |
| **菜单名称** | `FBA 发货` |
| **路径** | `/fba-shipments` |
| **权限标识** | `fba_shipment:read` |

### 权限控制

| 角色 | 可见性 | 操作权限 |
|------|--------|---------|
| 超级管理员 | ✅ | 全部 |
| 公司管理员 | ✅ | 本公司全部 |
| 运营经理 | ✅ | 本公司全部 |
| 运营专员 | ✅ | 本公司查看/创建/编辑自己的发货计划 |
| 财务 | ❌ | — |
| 仓库管理员 | ❌ | — |

> 注意：需要在 `permissions` 表中新增相关权限记录，并在 `menus` 表中配置菜单项。

---

## 二、功能范围

```
┌─────────────────────────────────────────────────────────────┐
│  本期实现（MVP）                                             │
│  1. FBA 发货计划列表 + 新建                                  │
│  2. 上传发货计划 Excel（模板由用户提供）                      │
│  3. 发货计划详情页（查看原始数据）                            │
│  4. 添加装箱数据（每箱重量/体积）                             │
│  5. 生成三个 Excel：                                         │
│     • 亚马逊上传模板（店铺 SKU）                              │
│     • 聚水潭上传模板（原产品 SKU）                            │
│     • 标签组模板（店铺 SKU + FNSKU + 包装信息）              │
│  6. 在线预览三个 Excel 数据 + 下载                            │
│  7. 单位换算（cm/kg ↔ in/lb）                               │
├─────────────────────────────────────────────────────────────┤
│  下期实现（延后）                                            │
│  • 直接对接 Amazon API 创建货件                              │
│  • 直接对接聚水潭 API                                        │
│  • 标签组工作流对接                                          │
│  • 发票生成、货代对接                                        │
└─────────────────────────────────────────────────────────────┘
```

---

## 三、数据库模型

### 3.1 发货计划主表（fba_shipments）

```prisma
model FbaShipment {
  id                String   @id @default(cuid())
  shipment_no       String   @unique // 发货单号，系统生成如 FBA20260910001
  shop_id           String   // 关联店铺（Amazon 店铺）
  company_id        String   // 所属公司主体
  status            FbaShipmentStatus @default(DRAFT)
  plan_name         String   // 发货计划名称
  total_items       Int      @default(0) // 总商品件数
  total_boxes       Int      @default(0) // 总箱数
  total_weight_kg   Decimal? @db.Decimal(10, 2)
  total_weight_lb   Decimal? @db.Decimal(10, 2)
  total_volume_cm3  Decimal? @db.Decimal(10, 2)
  total_volume_in3  Decimal? @db.Decimal(10, 2)
  original_excel    String?  // 原始上传 Excel 文件路径
  created_by        String   // 创建人
  created_at        DateTime @default(now())
  updated_at        DateTime @updatedAt
  deleted_at        DateTime?

  shop              Shop     @relation(fields: [shop_id], references: [id])
  items             FbaShipmentItem[]
  boxes             FbaShipmentBox[]

  @@index([shop_id])
  @@index([company_id])
  @@index([status])
}

enum FbaShipmentStatus {
  DRAFT      // 草稿（刚上传计划）
  BOXED      // 已装箱（添加了装箱数据）
  GENERATED  // 已生成文件
  SHIPPED    // 已发货
}
```

### 3.2 发货计划明细表（fba_shipment_items）

```prisma
model FbaShipmentItem {
  id              String   @id @default(cuid())
  shipment_id     String

  // 从发货计划 Excel 直接读取的字段
  fnsku           String?  // FNSKU
  merchant_sku    String   // 店铺 SKU（核心匹配字段）
  product_name    String   // 产品名称
  asin            String?  // ASIN
  price           Decimal? @db.Decimal(10, 2) // 售价
  inbound         Int?     @default(0) // Inbound 库存
  available       Int?     @default(0) // Available 库存
  fc_transfer     Int?     @default(0) // FC transfer
  awd_stock       Int?     @default(0) // 卫星仓库存
  total_stock     Int?     @default(0) // 总库存
  sales_30d       Int?     @default(0) // 30天销量
  sellable_days   Decimal? @db.Decimal(10, 2) // 可售天数
  suggested_qty   Int?     @default(0) // 预计补货数量
  actual_qty      Int      // 实际补货数量（核心）
  units_per_box   Int?     @default(0) // 单箱数量
  total_qty       Int?     @default(0) // 总数量（分X箱）
  package_type    String?  // 包装盒类型（中盒/大盒/透明袋等）

  // 映射关联字段
  product_id      String?  // 关联本地产品（通过 SKU 匹配）
  variant_id      String?  // 关联本地规格
  original_sku    String?  // 原产品 SKU（通过映射表查询）

  sort_order      Int      // 行顺序（非常重要，三个 Excel 按此排序）

  created_at      DateTime @default(now())
  updated_at      DateTime @updatedAt

  shipment        FbaShipment @relation(fields: [shipment_id], references: [id], onDelete: Cascade)

  @@index([shipment_id])
  @@index([merchant_sku])
  @@index([sort_order])
}
```

### 3.3 装箱信息表（fba_shipment_boxes）

```prisma
model FbaShipmentBox {
  id            String   @id @default(cuid())
  shipment_id   String
  box_no        String   // 箱号，如 Box-1, Box-2

  // 用户输入（公制）
  weight_kg     Decimal  @db.Decimal(10, 2)
  length_cm     Decimal  @db.Decimal(10, 2)
  width_cm      Decimal  @db.Decimal(10, 2)
  height_cm     Decimal  @db.Decimal(10, 2)

  // 自动换算（英制）
  weight_lb     Decimal  @db.Decimal(10, 2)
  length_in     Decimal  @db.Decimal(10, 2)
  width_in      Decimal  @db.Decimal(10, 2)
  height_in     Decimal  @db.Decimal(10, 2)

  // 体积（自动计算）
  volume_cm3    Decimal  @db.Decimal(10, 2)
  volume_in3    Decimal  @db.Decimal(10, 2)

  // 箱内商品分配
  items         Json     // [{ item_id, merchant_sku, original_sku, quantity }]

  created_at    DateTime @default(now())
  updated_at    DateTime @updatedAt

  shipment      FbaShipment @relation(fields: [shipment_id], references: [id], onDelete: Cascade)

  @@index([shipment_id])
}
```

---

## 四、SKU 映射规则（核心）

### 4.1 映射逻辑

发货计划 Excel 中只有 **Merchant SKU（店铺 SKU）**，系统需要自动映射到**原产品 SKU**：

```
发货计划 Excel
    │
    ├── Merchant SKU（店铺 SKU）
    │       │
    │       └── 匹配 store_product_variants.shop_sku
    │               │
    │               ├── 找到对应 store_product
    │               │       └── 关联 product_id
    │               │
    │               └── 找到对应 product
    │                       └── 原产品 SKU = products.sku
    │
    └── 实际补货数量 → 本次发货数量
```

### 4.2 映射示例

| Merchant SKU（店铺） | 原产品 SKU（聚水潭/仓库） | 说明 |
|---------------------|--------------------------|------|
| `28218162DR` | `28218162` | 去掉 `-DR` |
| `282181G5DR` | `282181G5` | 去掉 `-DR` |
| `D813AA25DR-A` | `D813AA25` | 去掉 `-DR-A` |
| `D813AA37DR-ET` | `D813AA37` | 去掉 `-DR-ET` |
| `T6080AAA01DR` | `T6080AAA01` | 去掉 `-DR` |
| `T669AA0DR-A` | `T669AA0` | 去掉 `-DR-A` |
| `T8076985982921AA43DR-A` | `T8076985982921AA43` | 去掉 `-DR-A` |

**映射算法：**
```typescript
function mapShopSkuToOriginalSku(merchantSku: string): string {
  // 规则：去掉尾部 -DR, -DR-A, -DR-ET, -DRN, -DRA 等后缀
  return merchantSku
    .replace(/-DR-[A-Z]+$/, '')  // 去掉 -DR-A, -DR-ET 等
    .replace(/-DR[A-Z]?$/, '')   // 去掉 -DR, -DRA, -DRN 等
    .replace(/-DR$/, '');        // 最后兜底去掉 -DR
}
```

> ⚠️ **注意**：如果映射失败（找不到对应的原产品 SKU），系统需要标记该行为"映射失败"，提示用户手动处理。

---

## 五、Excel 模板字段映射

### 5.1 发货计划 Excel（上传模板）

**Sheet1 字段：**

| Excel 列名 | 数据库字段 | 说明 | 必填 |
|-----------|-----------|------|------|
| FNSKU | `fnsku` | Amazon FNSKU | 否 |
| Merchant SKU | `merchant_sku` | **店铺 SKU，核心匹配字段** | ✅ |
| 产品 | `product_name` | 产品名称 | 否 |
| ASIN | `asin` | Amazon ASIN | 否 |
| Price | `price` | 售价 | 否 |
| Inbound | `inbound` | 入库库存 | 否 |
| Available | `available` | 可售库存 | 否 |
| FC transfer | `fc_transfer` | 转运库存 | 否 |
| 卫星仓 | `awd_stock` | 卫星仓库存 | 否 |
| 总库存 | `total_stock` | 总库存 | 否 |
| 30天销量 | `sales_30d` | 30天销量 | 否 |
| 可售天数 | `sellable_days` | 可售天数 | 否 |
| 预计补货数量 | `suggested_qty` | 建议补货数 | 否 |
| **实际补货数量** | `actual_qty` | **本次发货数量** | ✅ |
| **单箱数量** | `units_per_box` | **每箱装多少件** | ✅ |
| 总数量（分8箱） | `total_qty` | 总件数 | 否 |
| **包装盒** | `package_type` | **包装类型** | 否（可在系统补填） |

**导入规则：**
- `Merchant SKU` 为空的行**不导入**
- 所有字段保留，后续可能调整
- `sort_order` 按 Excel 行顺序（从 1 开始）
- 上传时自动触发 SKU 映射，查找对应 `original_sku`

### 5.2 亚马逊上传模板（生成）

**工作表：`Create workflow – template`**

| 行/列 | 内容 | 来源 |
|-------|------|------|
| 第 1 行（固定） | `Default prep owner` | 固定值 `Seller` |
| 第 2 行（固定） | `Default labeling owner` | 固定值 `Seller` |
| 第 3 行（空行） | | |
| 第 4 行（表头） | `Merchant SKU` | 固定 |
| | `Quantity` | 固定 |
| | `Expiration date` | 固定（留空） |
| | `Manufacturing lot code` | 固定（留空） |
| | `Units per box` | 固定（留空） |
| | `Number of boxes` | 固定（留空） |
| | `Box length (in)` | 固定（留空） |
| | `Box width (in)` | 固定（留空） |
| | `Box height (in)` | 固定（留空） |
| | `Box weight (lb)` | 固定（留空） |
| 数据行 | `Merchant SKU` | `fba_shipment_items.merchant_sku` |
| | `Quantity` | `fba_shipment_items.actual_qty` |
| | 其他列 | **全部留空** |

**行顺序**：与发货计划 Excel 的 `sort_order` 一致（去掉无 SKU 的行）。

### 5.3 聚水潭上传模板（生成）

**Sheet2 字段：**

| Excel 列名 | 来源 | 说明 |
|-----------|------|------|
| **商品编码** | `fba_shipment_items.original_sku` | 原产品 SKU（映射后的） |
| **数量** | `fba_shipment_items.actual_qty` | 实际补货数量 |
| 产品 | `fba_shipment_items.product_name` | 产品名称（非必填，用于核对） |

**行顺序**：与发货计划 Excel 的 `sort_order` 一致。

### 5.4 标签组模板（生成）

**字段：**

| Excel 列名 | 来源 | 说明 |
|-----------|------|------|
| **No.** | 行序号（1, 2, 3...） | 自动生成 |
| **FNSKU** | `fba_shipment_items.fnsku` | FNSKU |
| **Merchant SKU** | `fba_shipment_items.merchant_sku` | 店铺 SKU |
| **产品** | `fba_shipment_items.product_name` | 产品名称 |
| **单箱数量** | `fba_shipment_items.units_per_box` | 每箱件数 |
| **总数量（装X箱）** | `fba_shipment_items.total_qty` | 总件数 |
| **包装盒** | `fba_shipment_items.package_type` | 包装类型 |

**行顺序**：与发货计划 Excel 的 `sort_order` 一致。

---

## 六、单位换算规则

| 类型 | 用户输入 | 系统自动计算 | 换算公式 |
|------|---------|-------------|---------|
| **重量** | kg | lb | `lb = kg × 2.20462` |
| **长度** | cm | in | `in = cm × 0.393701` |
| **体积** | cm³ | in³ | `in³ = cm³ × 0.0610237` |

**前端展示：**
```
箱号: Box-1
重量: [ 12.5 ] kg  =  27.56 lb
尺寸: [ 50 ] × [ 40 ] × [ 30 ] cm
      = 19.69 × 15.75 × 11.81 in
体积: 60,000 cm³  =  3,661.42 in³
```

---

## 七、页面设计

### 7.1 FBA 发货列表页（/fba-shipments）

```
┌─────────────────────────────────────────────────────────────┐
│  FBA 发货管理                                [新建 FBA 发货] │
├─────────────────────────────────────────────────────────────┤
│  [店铺筛选 ▼] [状态 ▼] [搜索...]                            │
├─────────────────────────────────────────────────────────────┤
│  发货单号    │ 店铺        │ 计划名称    │ 商品数 │ 箱数 │ 状态     │ 操作   │
├─────────────────────────────────────────────────────────────┤
│  FBA2026... │ Amazon-US   │ 9月补货计划 │  28   │  8   │ 已生成   │ [详情] │
│  FBA2026... │ Amazon-EU   │ 秋季备货    │  15   │  5   │ 草稿     │ [详情] │
└─────────────────────────────────────────────────────────────┘
```

### 7.2 新建 FBA 发货弹窗

```
┌─────────────────────────────────────────┐
│  新建 FBA 发货                           │
├─────────────────────────────────────────┤
│  选择店铺: [ Amazon-US ▼ ]              │
│  计划名称: [________________]            │
├─────────────────────────────────────────┤
│  上传发货计划 Excel:                     │
│  ┌─────────────────────────────────┐    │
│  │  点击上传或拖拽文件至此          │    │
│  │  支持 .xlsx, .xls               │    │
│  └─────────────────────────────────┘    │
│  [下载发货计划模板]                      │
├─────────────────────────────────────────┤
│  [取消]                      [确认创建]  │
└─────────────────────────────────────────┘
```

### 7.3 发货计划详情页（/fba-shipments/{id}）

**顶部信息栏：**
```
发货单号: FBA20260910001    店铺: Amazon-US    状态: 已生成文件
总商品数: 28    总箱数: 8    总重量: 120kg / 264.55lb
```

**Tab 1: 发货明细**
```
┌─────────────────────────────────────────────────────────────────────────────┐
│  [添加装箱数据] [生成发货文件]                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  No. │ FNSKU │ 店铺SKU │ 原产品SKU │ 产品名称 │ 数量 │ 单箱数量 │ 包装盒 │
├─────────────────────────────────────────────────────────────────────────────┤
│  1   │ X004..│ 28218162DR │ 28218162 │ 莫代尔坎肩长袖 灰绿色;120 │ 8  │ 1 │ 中盒 │
│  2   │ X004..│ 28218165DR │ 28218165 │ 莫代尔坎肩长袖 灰绿色;150 │ 8  │ 1 │ 中盒 │
│  3   │ X004..│ 282181G5DR │ 282181G5 │ 莫代尔坎肩长袖 黑色;150   │ 64 │ 8 │ 中盒 │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Tab 2: 装箱信息**
```
┌─────────────────────────────────────────────────────────────────────────────┐
│  箱号   │ 重量(kg) │ 重量(lb) │ 尺寸(cm)        │ 尺寸(in)         │ 体积      │
├─────────────────────────────────────────────────────────────────────────────┤
│  Box-1  │  12.50   │  27.56   │ 50×40×30        │ 19.69×15.75×11.81│ 60,000cm³ │
│         │          │          │                 │                  │ 3,661in³  │
├─────────────────────────────────────────────────────────────────────────────┤
│  箱内商品：                                                                │
│  28218162DR (原: 28218162) × 1, 28218165DR (原: 28218165) × 1, ...       │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Tab 3: 发货文件（生成后显示）**
```
┌─────────────────────────────────────────────────────────────────────────────┐
│  已生成发货文件（3个）                                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  文件名                              │ 用途           │ 操作                │
├─────────────────────────────────────────────────────────────────────────────┤
│  amazon_upload_20260910.xlsx        │ 亚马逊上传     │ [预览] [下载]       │
│  jushuitan_upload_20260910.xls      │ 聚水潭上传     │ [预览] [下载]       │
│  label_group_20260910.xlsx          │ 标签组         │ [预览] [下载]       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 7.4 添加装箱数据弹窗

```
┌─────────────────────────────────────────┐
│  添加装箱数据                            │
├─────────────────────────────────────────┤
│  箱号: [ Box-1 ]                        │
├─────────────────────────────────────────┤
│  重量: [ 12.5 ] kg  =  27.56 lb        │
├─────────────────────────────────────────┤
│  尺寸:                                │
│  长: [ 50 ] cm  =  19.69 in           │
│  宽: [ 40 ] cm  =  15.75 in           │
│  高: [ 30 ] cm  =  11.81 in           │
│  体积: 60,000 cm³  =  3,661.42 in³    │
├─────────────────────────────────────────┤
│  箱内商品分配（从发货明细中选择）:        │
│  ┌─────────────┬──────────┬──────────┐ │
│  │ 店铺SKU      │ 产品名称  │ [数量]   │ │
│  │ 28218162DR   │ 莫代尔... │ [  1   ] │ │
│  │ 28218165DR   │ 莫代尔... │ [  1   ] │ │
│  │ ...          │          │          │ │
│  └─────────────┴──────────┴──────────┘ │
├─────────────────────────────────────────┤
│  [取消]                      [确认保存]  │
└─────────────────────────────────────────┘
```

---

## 八、核心业务流程

```
1. 用户点击侧边栏「发货中心」→「FBA 发货」
2. 进入 FBA 发货列表页
3. 点击「新建 FBA 发货」
4. 选择店铺（Amazon 店铺）
5. 上传发货计划 Excel
6. 系统解析 Excel：
   - 读取每行数据
   - 用 Merchant SKU 匹配 store_product_variants.shop_sku
   - 找到对应原产品 SKU（products.sku）
   - 计算 sort_order（行顺序）
   - 保存到 fba_shipment_items
7. 进入详情页，展示发货明细
8. 用户点击「添加装箱数据」：
   - 输入每箱重量(kg)、尺寸(cm)
   - 系统自动换算 lb/in
   - 分配箱内商品及数量
   - 保存到 fba_shipment_boxes
9. 用户点击「生成发货文件」：
   - 系统生成三个 Excel
   - 亚马逊模板：Merchant SKU + Quantity（其他列留空）
   - 聚水潭模板：原产品 SKU + Quantity + 产品名称
   - 标签组模板：No. + FNSKU + Merchant SKU + 产品 + 单箱数量 + 总数量 + 包装盒
   - 三个文件行顺序完全一致（按 sort_order）
10. 用户可在线预览或下载三个文件
```

---

## 九、包装盒类型配置

包装盒类型建议做成可配置项（系统设置或枚举）：

```typescript
const PACKAGE_TYPES = [
  '中盒',
  '大盒', 
  '透明袋',
  '小盒',
  // 可扩展
];
```

来源：
- **方案 A**：发货计划 Excel 中增加「包装盒」列，上传时读取
- **方案 B**：上传后在系统详情页手动选择/批量设置
- **方案 C**：两者结合（Excel 有值则读取，无值则在系统补填）

---

## 十、错误处理

| 场景 | 处理方式 |
|------|---------|
| **SKU 映射失败** | 该行标记为红色，提示"未找到对应原产品 SKU"，允许用户手动选择关联 |
| **实际补货数量为 0/空** | 提示"实际补货数量不能为 0"，该行不导入 |
| **重复的 Merchant SKU** | 允许多次出现（不同包装行），但需提示确认 |
| **Excel 格式错误** | 提示"请上传正确的发货计划模板"，显示具体错误行 |

---

## 十一、开发顺序

1. **数据库迁移**：创建 `fba_shipments`, `fba_shipment_items`, `fba_shipment_boxes` 表
2. **系统菜单配置**：在侧边栏新增「发货中心」→「FBA 发货」菜单
3. **发货计划上传 API**：解析 Excel，保存数据，触发 SKU 映射
4. **发货计划列表/详情页面**：展示数据，支持筛选
5. **SKU 映射服务**：实现 `merchant_sku → original_sku` 映射逻辑
6. **装箱数据管理**：添加/编辑/删除装箱信息，单位换算
7. **Excel 生成服务**：
   - 亚马逊模板生成（xlsx）
   - 聚水潭模板生成（xls）
   - 标签组模板生成（xlsx）
8. **文件预览与下载**：在线预览三个文件，支持下载
9. **验证测试**：用真实发货计划测试全流程

---

## 十二、明确不做

- [ ] 不做 Amazon API 对接（不上传至 Amazon 后台）
- [ ] 不做聚水潭 API 对接（不上传至聚水潭后台）
- [ ] 不做标签组工作流对接（只生成 Excel 发给标签组）
- [ ] 不做自动计算建议补货数量（从 Excel 读取即可）
- [ ] 不做多店铺混装（一个发货计划对应一个店铺）
- [ ] 不做库存实时同步

---

*文档生成时间：2026-09-10*
*版本：v1.1（已整合菜单配置）*
