import axios from 'axios';

/** Lấy thông báo lỗi từ API (axios) an toàn — không dùng `any`. */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ error?: string }>(err)) {
    return err.response?.data?.error || fallback;
  }
  return fallback;
}
