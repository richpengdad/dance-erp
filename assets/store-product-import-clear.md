# 店铺产品导入与批量清除需求文档

> **⚠️ 重要提示**
> - 基于现有店铺产品管理功能扩展
> - 技术栈：Next.js 15 App Router + TypeScript + Drizzle ORM + Supabase

---

## 一、功能概述

在现有「店铺产品管理」页面增加两个功能：
1. **Excel 导入店铺产品**：通过上传 Excel 批量将中台规格关联到店铺
2. **批量清除店铺产品**：按店铺批量删除已关联的店铺产品

---

## 二、Excel 导入店铺产品

### 2.1 入口位置

在店铺产品列表页（`/products/store-products`）顶部操作栏增加：
- **[导入店铺产品]** 按钮（在「上架产品」按钮旁边）

### 2.2 导入弹窗

```
┌─────────────────────────────────────────┐
│  导入店铺产品                            │
├─────────────────────────────────────────┤
│  选择店铺: [ 请选择店铺 ▼ ]              │
│                                          │
│  上传 Excel 文件:                        │
│  ┌─────────────────────────────────┐    │
│  │  点击上传或拖拽文件至此          │    │
│  │  支持 .xlsx, .xls               │    │
│  └─────────────────────────────────┘    │
│                                          │
│  [下载导入模板]                          │
│                                          │
│  Excel 格式要求:                         │
│  • 第 1 行: 表头（店铺SKU | 中台SKU）    │
│  • 从第 2 行开始: 数据行                 │
│  • 同一中台SKU出现多次时，以最后一行为准 │
├─────────────────────────────────────────┤
│  [取消]                      [开始导入]  │
└─────────────────────────────────────────┘
```

### 2.3 Excel 模板格式

| 列名 | 说明 | 示例 |
|------|------|------|
| **店铺SKU** | 该规格在该店铺下的自定义 SKU | `k11-001` |
| **中台SKU** | 数据中台（ProductVariant）的 SKU | `BL-LEO-BLK-S` |

**示例：**
```
店铺SKU      | 中台SKU
-------------|-------------
k11-001      | BL-LEO-BLK-S
k11-002      | BL-LEO-BLK-M
k11-003      | BL-LEO-WHT-S
k22-001      | LT-SHO-RED-37
```

### 2.4 导入处理逻辑

```typescript
// 伪代码
async function importStoreProducts(shopId: string, excelRows: Row[]) {
  const stats = {
    productCount: 0,      // 成功导入的产品（款式）数量
    variantCount: 0,      // 成功导入的规格数量
    unmatchedCount: 0,    // 未匹配的中台SKU数量
    duplicateCount: 0,    // 因重复出现被忽略的数量
    unmatchedRows: [],    // 未匹配的行记录
  };

  // Step 1: 去重处理 — 同一中台SKU保留最后一行
  const skuMap = new Map<string, Row>(); // key: 中台SKU, value: 行数据
  for (const row of excelRows) {
    if (skuMap.has(row.中台SKU)) {
      stats.duplicateCount++;
    }
    skuMap.set(row.中台SKU, row); // 后面的覆盖前面的
  }

  // Step 2: 按行处理
  const processedProducts = new Set<string>(); // 记录已处理的产品ID

  for (const [midSku, row] of skuMap) {
    // 2.1 查找中台规格
    const variant = await db.productVariants.findBySku(midSku);

    if (!variant) {
      // 中台SKU不存在，记录未匹配
      stats.unmatchedCount++;
      stats.unmatchedRows.push({
        rowIndex: row.rowIndex,
        shopSku: row.店铺SKU,
        midSku: row.中台SKU,
        reason: '中台SKU不存在',
      });
      continue;
    }

    // 2.2 查找或创建 ShopProduct
    let shopProduct = await db.shopProducts.findByShopAndProduct(shopId, variant.productId);

    if (!shopProduct) {
      // 创建新的店铺产品关联
      shopProduct = await db.shopProducts.create({
        shopId,
        productId: variant.productId,
        externalProductId: null,
        listingStatus: 'PENDING',
        salesStatus: 'NORMAL',
      });
      stats.productCount++;
    }

    // 2.3 查找或创建 ShopProductVariant
    const existingSpv = await db.shopProductVariants.findByShopProductAndVariant(
      shopProduct.id, 
      variant.id
    );

    if (existingSpv) {
      // 已存在，更新 shopSku（覆盖）
      await db.shopProductVariants.update(existingSpv.id, {
        shopSku: row.店铺SKU,
        salePrice: 0,
        originalPrice: null,
      });
    } else {
      // 创建新的店铺规格关联
      await db.shopProductVariants.create({
        shopProductId: shopProduct.id,
        variantId: variant.id,
        shopSku: row.店铺SKU,
        salePrice: 0,
        originalPrice: null,
        currency: shop.currency, // 继承店铺币种
        isEnabled: true,
      });
      stats.variantCount++;
      processedProducts.add(variant.productId);
    }
  }

  // 修正 productCount：应该是实际涉及的不同产品数量
  stats.productCount = processedProducts.size;

  return stats;
}
```

### 2.5 导入规则详解

| 规则 | 说明 |
|------|------|
| **规格维度** | 导入的是规格级（SKU级），不是产品级。同一产品的不同规格可以分别导入 |
| **去重策略** | 同一中台SKU在Excel中出现多次，**以最后一行为准**，前面的算作重复忽略 |
| **中台SKU不存在** | 直接跳过，计入"未匹配"，不中断导入流程 |
| **价格处理** | 所有导入的规格，`salePrice` 默认设为 `0`，`originalPrice` 设为 `null` |
| **店铺产品去重** | 同一店铺+同一产品，只创建一个 `ShopProduct` 记录 |
| **店铺规格去重** | 同一 `ShopProduct` + 同一 `Variant`，只创建一个 `ShopProductVariant` 记录；如果已存在则更新 `shopSku` |

### 2.6 导入结果提示

导入完成后，弹出结果提示：

```
┌─────────────────────────────────────────┐
│  导入完成 ✅                              │
├─────────────────────────────────────────┤
│  导入店铺: Amazon-US                     │
│                                          │
│  📦 成功导入产品（款式）: 15 款           │
│  📋 成功导入规格: 42 个                   │
│  ❌ 未匹配中台SKU: 3 个                   │
│  🔄 因重复忽略: 5 个                      │
│                                          │
│  [查看未匹配详情]  [下载失败记录]          │
├─────────────────────────────────────────┤
│                    [关闭]                │
└─────────────────────────────────────────┘
```

**统计口径：**
- **产品（款式）数量**：成功导入的不同 `product_id` 的去重数量
- **规格数量**：成功创建/更新的 `ShopProductVariant` 数量
- **未匹配**：Excel 中的中台 SKU 在 `ProductVariant` 表中找不到的数量
- **重复忽略**：同一中台 SKU 在 Excel 中出现多次，被后面行覆盖的前面行的数量

### 2.7 未匹配详情

点击「查看未匹配详情」弹出表格：

```
┌─────────────────────────────────────────┐
│  未匹配记录（3条）                        │
├─────────────────────────────────────────┤
│  Excel行号 │ 店铺SKU      │ 中台SKU      │
├─────────────────────────────────────────┤
│  第 8 行   │ k11-008      | UNKNOWN-001 │
│  第 15 行  │ k22-015      | UNKNOWN-002 │
│  第 23 行  │ k33-023      | UNKNOWN-003 │
├─────────────────────────────────────────┤
│  [下载为Excel]              [关闭]       │
└─────────────────────────────────────────┘
```

点击「下载失败记录」生成 Excel：
- 文件名：`import_failed_20260915.xlsx`
- 列：Excel行号、店铺SKU、中台SKU、失败原因

---

## 三、批量清除店铺产品

### 3.1 入口位置

在店铺产品列表页（`/products/store-products`）顶部操作栏增加：
- **[批量清除]** 按钮（在「导入店铺产品」按钮旁边）

### 3.2 清除弹窗

```
┌─────────────────────────────────────────┐
│  ⚠️ 批量清除店铺产品                      │
├─────────────────────────────────────────┤
│  选择要清除的店铺:                        │
│  [ 请选择店铺 ▼ ]                         │
│                                          │
│  ⚠️ 警告：此操作将删除该店铺下所有已关联   │
│     的产品及规格数据，且不可恢复！          │
│                                          │
│  该店铺当前关联产品数: --（选择后显示）     │
│  该店铺当前关联规格数: --（选择后显示）     │
├─────────────────────────────────────────┤
│  [取消]            [确认清除（二次确认）]   │
└─────────────────────────────────────────┘
```

### 3.3 二次确认

点击「确认清除」后，弹出二次确认：

```
┌─────────────────────────────────────────┐
│  ⚠️ 二次确认                             │
├─────────────────────────────────────────┤
│  您确定要清除 Amazon-US 店铺下的所有      │
│  产品关联吗？                             │
│                                          │
│  这将删除:                                │
│  • 15 款产品关联                          │
│  • 42 个规格关联                          │
│                                          │
│  此操作不可恢复！                         │
├─────────────────────────────────────────┤
│  [取消]                      [确认删除]   │
└─────────────────────────────────────────┘
```

### 3.4 清除逻辑

```typescript
async function batchClearStoreProducts(shopId: string) {
  // 1. 查询该店铺下的所有 ShopProduct
  const shopProducts = await db.shopProducts.findMany({
    where: { shopId, deletedAt: null },
  });

  // 2. 软删除 ShopProductVariant（级联）
  await db.shopProductVariants.updateMany({
    where: { 
      shopProductId: { in: shopProducts.map(sp => sp.id) }
    },
    data: { deletedAt: new Date() }
  });

  // 3. 软删除 ShopProduct
  await db.shopProducts.updateMany({
    where: { shopId },
    data: { deletedAt: new Date() }
  });

  return {
    clearedProducts: shopProducts.length,
    clearedVariants: /* 统计删除的规格数 */
  };
}
```

**注意：**
- 使用**软删除**（`deletedAt` 标记），不是物理删除
- 级联删除该店铺下所有 `ShopProduct` 及其关联的 `ShopProductVariant`
- 不影响 `Product` 和 `ProductVariant` 中台数据
- 操作后刷新列表

---

## 四、店铺产品列表页调整

### 4.1 顶部操作栏

```
[店铺筛选 ▼] [状态 ▼] [搜索...]    [导入店铺产品] [批量清除] [上架产品]
```

### 4.2 规格数显示修正

现有列表中「规格数」列需要修正统计逻辑：

**修正前（错误）：**
```typescript
// 错误：统计的是产品总规格数
variantCount: product.variants.length
```

**修正后（正确）：**
```typescript
// 正确：统计的是该店铺产品实际关联的规格数
variantCount: shopProduct.shopProductVariants.filter(v => !v.deletedAt).length
```

**示例：**
- 中台产品 A 有 12 个规格
- 但关联到 Amazon-US 店铺时只导入了 3 个规格
- 列表中显示：**规格数 3**（不是 12）

---

## 五、数据库相关

### 5.1 确认现有表结构

基于现有 Schema，导入功能涉及：

```prisma
// ShopProduct（已有）
model ShopProduct {
  id                String   @id @default(cuid())
  shopId            String
  productId         String
  externalProductId String?
  listingStatus     ListingStatus @default(PENDING)
  salesStatus       SalesStatus   @default(NORMAL)
  // ... 其他字段
  variants          ShopProductVariant[]
}

// ShopProductVariant（已有）
model ShopProductVariant {
  id              String   @id @default(cuid())
  shopProductId   String
  variantId       String
  shopSku         String?
  salePrice       Decimal? @db.Decimal(10, 2)
  originalPrice   Decimal? @db.Decimal(10, 2)
  currency        String?
  isEnabled       Boolean  @default(true)
  // ... 其他字段
}

// ProductVariant（已有，中台规格表）
model ProductVariant {
  id        String @id @default(cuid())
  productId String
  sku       String @unique  // 中台SKU，用于匹配
  // ... 其他字段
}
```

### 5.2 索引确认

确保以下索引存在（用于导入时的快速查询）：

```sql
-- 用于根据中台SKU查找规格
CREATE INDEX idx_product_variants_sku ON product_variants(sku);

-- 用于查找店铺+产品的关联
CREATE INDEX idx_shop_products_shop_product ON shop_products(shop_id, product_id);

-- 用于查找店铺规格是否已存在
CREATE INDEX idx_shop_product_variants_sp_variant ON shop_product_variants(shop_product_id, variant_id);
```

---

## 六、开发顺序

1. **导入弹窗前端**：上传组件、店铺选择、模板下载
2. **导入解析 API**：Excel 解析、去重、SKU 匹配、数据写入
3. **导入结果展示**：统计信息、未匹配详情、失败记录下载
4. **批量清除前端**：清除弹窗、二次确认
5. **批量清除 API**：软删除逻辑
6. **列表页调整**：顶部按钮、规格数统计修正
7. **测试验证**：用真实 Excel 测试导入流程

---

## 七、明确不做

- [ ] 不做导入时的价格设置（价格默认 0，后续在编辑页面修改）
- [ ] 不做导入时的图片/素材关联
- [ ] 不做批量清除的物理删除（只用软删除）
- [ ] 不做导入历史记录查询
- [ ] 不做部分清除（只能按店铺全清）

---

*文档生成时间：2026-09-15*
*版本：v1.0*
