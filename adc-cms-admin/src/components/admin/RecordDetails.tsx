import React from 'react';

export interface RecordDetailItem {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Chiếm 2 cột trên màn hình rộng (mặc định 1 cột). */
  wide?: boolean;
}

export interface RecordDetailsProps {
  items: RecordDetailItem[];
}

/** Khối chi tiết dùng trong expanded row của DataTable. */
export default function RecordDetails({ items }: RecordDetailsProps) {
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-3 py-1 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item, index) => (
        <div key={index} className={item.wide ? 'sm:col-span-2' : undefined}>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {item.label}
          </div>
          <div className="mt-0.5 break-words text-sm text-slate-700">{item.value ?? '—'}</div>
        </div>
      ))}
    </div>
  );
}
