/**
 * Base URL của backend (API + file tĩnh /uploads/...).
 * Đọc NEXT_PUBLIC_API_URL, mặc định http://localhost:5088.
 */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5088').replace(/\/+$/, '');

/** Ghép URL đầy đủ cho file media (thêm Base URL backend nếu là đường dẫn tương đối). */
export function assetUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}
