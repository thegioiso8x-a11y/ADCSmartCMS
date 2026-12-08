'use client';

import React from 'react';
import { Empty, Table } from 'antd';
import type { TableProps } from 'antd';
import type { ColumnType, ColumnsType } from 'antd/es/table';

type ExpandableConfig<T> = NonNullable<TableProps<T>['expandable']>;

export interface DataTableProps<T> extends TableProps<T> {
  /** Nội dung mặc định khi bảng rỗng. */
  emptyText?: React.ReactNode;
  /** Bật expand row để hiển thị chi tiết bản ghi. */
  renderExpanded?: (record: T) => React.ReactNode;
}

/** So sánh giá trị thô phục vụ sort cột (null/undefined xuống cuối). */
export function compareValues(a: unknown, b: unknown): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), 'vi', { numeric: true, sensitivity: 'base' });
}

/** Tự động thêm sorter cho cột có dataIndex dạng chuỗi (giữ nguyên sorter đã khai báo). */
export function withSorters<T extends object>(columns?: ColumnsType<T>): ColumnsType<T> | undefined {
  if (!columns) return columns;
  return columns.map((col) => {
    const column = col as ColumnType<T>;
    if ('children' in column && column.children) return col;
    if (column.sorter) return col;
    const dataIndex = column.dataIndex;
    if (typeof dataIndex !== 'string') return col;
    return {
      ...column,
      sorter: (a: T, b: T) =>
        compareValues(
          (a as unknown as Record<string, unknown>)[dataIndex],
          (b as unknown as Record<string, unknown>)[dataIndex]
        ),
      showSorterTooltip: false,
    };
  });
}

/** Bảng dữ liệu chuẩn — nền trắng, viền mảnh, sort cột, expand row, phân trang cuối bảng. */
export default function DataTable<T extends object>({
  columns,
  dataSource,
  pagination,
  scroll,
  locale,
  expandable,
  emptyText,
  renderExpanded,
  className,
  ...rest
}: DataTableProps<T>) {
  const mergedExpandable: ExpandableConfig<T> | undefined = renderExpanded
    ? { expandedRowRender: (record) => renderExpanded(record), ...expandable }
    : expandable;

  return (
    <div className={`cf-table ${className ?? ''}`.trim()}>
      <Table<T>
        {...rest}
        columns={withSorters(columns)}
        dataSource={dataSource}
        expandable={mergedExpandable}
        scroll={scroll ?? { x: 'max-content' }}
        pagination={
          pagination === false
            ? false
            : {
                position: ['bottomRight'],
                showSizeChanger: false,
                showTotal: (total) => `Tổng ${total} bản ghi`,
                ...pagination,
              }
        }
        locale={{ emptyText: emptyText ?? <Empty description="Chưa có dữ liệu" />, ...locale }}
      />
    </div>
  );
}
