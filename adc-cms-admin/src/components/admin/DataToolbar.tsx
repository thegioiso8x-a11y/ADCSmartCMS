import React from 'react';

export interface DataToolbarProps {
  /** Ô tìm kiếm / bộ lọc chính (căn trái). */
  search?: React.ReactNode;
  /** Bộ lọc phụ (căn trái, sau ô tìm kiếm). */
  filters?: React.ReactNode;
  /** Action phụ + nút chính (căn phải). */
  actions?: React.ReactNode;
  className?: string;
}

/** Thanh công cụ chuẩn cho bảng dữ liệu: tìm kiếm trái — lọc/action phải. */
export default function DataToolbar({ search, filters, actions, className }: DataToolbarProps) {
  return (
    <div className={`cf-toolbar ${className ?? ''}`.trim()}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {search}
        {filters}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
