-- 012_todos_reminders.sql
-- 创建待办和提醒表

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

CREATE TABLE IF NOT EXISTS reminders (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(300) NOT NULL,
  content TEXT,
  link_url VARCHAR(500),
  source_type VARCHAR(50),
  source_id VARCHAR(36),
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reminders_user_read_idx ON reminders(user_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS reminders_source_idx ON reminders(source_type, source_id);

-- 授权 PostgREST 角色
GRANT ALL ON todos TO postgrest_auth;
GRANT ALL ON reminders TO postgrest_auth;
GRANT ALL ON SEQUENCE todos_id_seq TO postgrest_auth;
GRANT ALL ON SEQUENCE reminders_id_seq TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgrest_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgrest_auth;
