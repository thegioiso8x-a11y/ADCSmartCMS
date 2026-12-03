/** Màu Tag Ant Design theo trạng thái đơn hàng. */
export const ORDER_STATUS_COLOR: Record<string, string> = {
  pending: 'gold',
  confirmed: 'blue',
  processing: 'geekblue',
  shipping: 'cyan',
  completed: 'green',
  cancelled: 'red',
};

/** Màu Tag Ant Design theo trạng thái thanh toán. */
export const PAYMENT_STATUS_COLOR: Record<string, string> = {
  unpaid: 'orange',
  paid: 'green',
  refunded: 'purple',
};
