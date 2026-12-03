import bcrypt from 'bcryptjs';

/**
 * 对明文密码进行 bcrypt 哈希
 */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

/**
 * 校验明文密码与哈希是否匹配
 * - 空 hash 一律拒绝
 * - bcrypt 格式 ($2a/$2b/$2y) 使用 bcrypt.compare
 * - 非 bcrypt 格式（历史明文）做明文比对，兼容旧数据
 * 返回 { valid, needsUpgrade } —— needsUpgrade=true 表示密码是明文需要升级
 */
export async function verifyPassword(
  plain: string,
  hash: string | null | undefined
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (!hash) return { valid: false, needsUpgrade: false };

  // bcrypt 格式
  if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
    const match = await bcrypt.compare(plain, hash);
    return { valid: match, needsUpgrade: false };
  }

  // 历史明文密码（含 hashed_ 前缀的旧格式）
  const storedPlain = hash.startsWith('hashed_') ? hash.slice(7) : hash;
  if (plain === storedPlain) {
    return { valid: true, needsUpgrade: true };
  }

  return { valid: false, needsUpgrade: false };
}

/**
 * 生成随机初始密码（10位，含字母+数字）
 */
export function randomInitialPassword(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 10; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}
