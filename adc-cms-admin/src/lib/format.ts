/** Định dạng tiền VNĐ: 1234567 -> "1.234.567 ₫". */
export function formatVnd(value: number): string {
  return `${Number(value || 0).toLocaleString('vi-VN')} ₫`;
}
