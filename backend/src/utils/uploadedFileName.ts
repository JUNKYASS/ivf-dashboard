/**
 * Multer/busboy передаёт originalname как latin1-байты; кириллица в UTF-8 ломается без перекодировки.
 */
export function decodeUploadedFileName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;

  if (/[\u0400-\u04FF]/.test(trimmed)) {
    return trimmed;
  }

  const fromLatin1 = Buffer.from(trimmed, 'latin1').toString('utf8');
  if (/[\u0400-\u04FF]/.test(fromLatin1)) {
    return fromLatin1;
  }

  return trimmed;
}
