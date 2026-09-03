import { S3Storage } from 'coze-coding-dev-sdk';

let storageInstance: S3Storage | null = null;

export function getStorage(): S3Storage {
  if (!storageInstance) {
    storageInstance = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }
  return storageInstance;
}

/**
 * Generate a presigned URL for a stored file key.
 * Returns null if the key is empty or S3 is not configured.
 */
export async function getPresignedUrl(fileKey: string | null | undefined, expireTime = 86400): Promise<string | null> {
  if (!fileKey) return null;
  try {
    const storage = getStorage();
    return await storage.generatePresignedUrl({ key: fileKey, expireTime });
  } catch {
    return null;
  }
}
