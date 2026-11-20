-- 021_password_hash_migration.sql
-- B1: 将存量明文密码迁移为 bcrypt 哈希
-- 安全可重复执行：只处理非 bcrypt 格式的 password_hash

-- 使用 pgcrypto 的 crypt + gen_salt 实现 bcrypt（cost=10）
-- 对于已经是 $2a$/$2b$ 前缀的记录跳过
-- 对于 NULL 或空字符串的记录，设置为默认密码 'DanceERP2024!' 的哈希

DO $$
BEGIN
  -- 1. 将非 bcrypt 格式的密码（明文或旧格式假哈希）迁移为 bcrypt
  UPDATE sys_users
  SET password_hash = crypt(password_hash, gen_salt('bf', 10))
  WHERE password_hash IS NOT NULL
    AND password_hash != ''
    AND password_hash NOT LIKE '$2a$%'
    AND password_hash NOT LIKE '$2b$%'
    AND password_hash NOT LIKE '$2y$%';

  -- 2. 对于 NULL 或空字符串的密码，设置默认密码 'DanceERP2024!' 的 bcrypt 哈希
  UPDATE sys_users
  SET password_hash = crypt('DanceERP2024!', gen_salt('bf', 10))
  WHERE password_hash IS NULL OR password_hash = '';

  RAISE NOTICE 'Password hash migration completed';
END $$;

-- 验证：所有用户的 password_hash 都应该是 bcrypt 格式
-- SELECT id, username,
--   CASE
--     WHEN password_hash LIKE '$2a$%' OR password_hash LIKE '$2b$%' OR password_hash LIKE '$2y$%'
--     THEN 'bcrypt'
--     ELSE 'PLAINTEXT (needs attention!)'
--   END AS hash_type
-- FROM sys_users;
