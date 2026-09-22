-- 010_package_boxes.sql
-- 包装盒管理表 + store_products 关联字段
-- 安全可重复执行

BEGIN;

-- ==================== 包装盒管理表 ====================
CREATE TABLE IF NOT EXISTS package_boxes (
    id          VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    length_cm   NUMERIC(10, 2),
    width_cm    NUMERIC(10, 2),
    height_cm   NUMERIC(10, 2),
    weight_kg   NUMERIC(10, 3),
    brand_id    VARCHAR(36),
    company_id  VARCHAR(36) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    remark      TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引
CREATE INDEX IF NOT EXISTS package_boxes_company_id_idx ON package_boxes(company_id);
CREATE INDEX IF NOT EXISTS package_boxes_brand_id_idx ON package_boxes(brand_id);
CREATE INDEX IF NOT EXISTS package_boxes_is_active_idx ON package_boxes(is_active);

-- ==================== store_products 新增 package_box_id ====================
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS package_box_id VARCHAR(36);
CREATE INDEX IF NOT EXISTS store_products_package_box_id_idx ON store_products(package_box_id);

-- 外键
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'package_boxes_company_id_fkey') THEN
        ALTER TABLE package_boxes ADD CONSTRAINT package_boxes_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'package_boxes_brand_id_fkey') THEN
        ALTER TABLE package_boxes ADD CONSTRAINT package_boxes_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conname = 'store_products_package_box_id_fkey') THEN
        ALTER TABLE store_products ADD CONSTRAINT store_products_package_box_id_fkey FOREIGN KEY (package_box_id) REFERENCES package_boxes(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 授权
GRANT ALL ON package_boxes TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;

COMMIT;

SELECT '010 包装盒管理表创建完成' AS result;
