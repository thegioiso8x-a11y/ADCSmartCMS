/** Kiểm tra MIME có phải ảnh. */
export function isImage(mime?: string | null): boolean {
  return Boolean(mime && mime.startsWith('image/'));
}

/** Kiểm tra MIME có phải video. */
export function isVideo(mime?: string | null): boolean {
  return Boolean(mime && mime.startsWith('video/'));
}
