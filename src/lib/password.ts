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
 * - 非 bcrypt 格式（历史明文/hashed_ 前缀）一律拒绝
 */
export async function verifyPassword(
  plain: string,
  hash: string | null | undefined
): Promise<boolean> {
  if (!hash) return false;
  if (!hash.startsWith('$2')) return false; // 历史明文/hashed_ 数据拒绝
  return bcrypt.compare(plain, hash);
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
