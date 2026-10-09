-- 015: 创建 import_logs 表（导入记录模块）
BEGIN;

CREATE TABLE IF NOT EXISTS import_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50) NOT NULL DEFAULT 'store_products',
  store_id VARCHAR(36) REFERENCES stores(id) ON DELETE SET NULL,
  store_name VARCHAR(200),
  file_name VARCHAR(500),
  total_rows INTEGER DEFAULT 0,
  matched_count INTEGER DEFAULT 0,
  unmatched_count INTEGER DEFAULT 0,
  unmatched_data JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'success',
  error_message TEXT,
  operator_id VARCHAR(36),
  operator_name VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS import_logs_type_idx ON import_logs(type);
CREATE INDEX IF NOT EXISTS import_logs_created_idx ON import_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS import_logs_store_idx ON import_logs(store_id);

COMMIT;

-- 验证
SELECT 'import_logs' AS table_name, COUNT(*) AS column_count
FROM information_schema.columns
WHERE table_name = 'import_logs' AND table_schema = 'public';
