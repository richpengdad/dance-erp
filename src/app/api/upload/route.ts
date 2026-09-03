import { getStorage } from '@/lib/storage';
import { ok, fail } from '@/lib/api';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return fail('未检测到上传文件');
    }

    // Validate file type (images and PDFs for business licenses)
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      return fail('仅支持 JPG/PNG/WebP 图片或 PDF 文件');
    }

    // Max 10MB
    if (file.size > 10 * 1024 * 1024) {
      return fail('文件大小不能超过 10MB');
    }

    const storage = getStorage();
    const buffer = Buffer.from(await file.arrayBuffer());

    const fileName = `licenses/${file.name}`;
    const fileKey = await storage.uploadFile({
      fileContent: buffer,
      fileName,
      contentType: file.type,
    });

    const url = await storage.generatePresignedUrl({ key: fileKey, expireTime: 86400 });

    return ok({ key: fileKey, url }, '上传成功');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
