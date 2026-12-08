'use client';

import React, { useState } from 'react';
import { Tabs } from 'antd';
import type { TabsProps } from 'antd';
import {
  ShoppingCartOutlined, BarcodeOutlined, TagsOutlined,
} from '@ant-design/icons';
import OrdersTab from './components/OrdersTab';
import VariantsTab from './components/VariantsTab';
import PromotionsTab from './components/PromotionsTab';
import PageHeader from '@/components/admin/PageHeader';

/**
 * Trang Quản lý Thương mại điện tử (/dashboard/ecommerce)
 * ------------------------------------------------------
 * Gồm 3 tab tách riêng component để dễ bảo trì:
 *  - Orders:     danh sách đơn hàng (mock) + cập nhật trạng thái (API thật).
 *  - Variants:   chọn Content Type → Entry → quản lý biến thể SKU (API thật).
 *  - Promotions: mã giảm giá (mock list) + tạo mới + validate (API thật).
 */
export default function EcommercePage() {
  const [activeKey, setActiveKey] = useState('orders');

  const items: TabsProps['items'] = [
    {
      key: 'orders',
      label: (
        <span className="flex items-center gap-2 font-medium">
          <ShoppingCartOutlined />
          Đơn hàng
        </span>
      ),
      children: <OrdersTab />,
    },
    {
      key: 'variants',
      label: (
        <span className="flex items-center gap-2 font-medium">
          <BarcodeOutlined />
          Biến thể (SKU)
        </span>
      ),
      children: <VariantsTab />,
    },
    {
      key: 'promotions',
      label: (
        <span className="flex items-center gap-2 font-medium">
          <TagsOutlined />
          Mã giảm giá
        </span>
      ),
      children: <PromotionsTab />,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<ShoppingCartOutlined />}
        title="Thương mại điện tử"
        description="Quản lý đơn hàng, biến thể sản phẩm (SKU) và mã giảm giá của site hiện tại."
      />

      {/* Tabs */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <Tabs
          activeKey={activeKey}
          onChange={setActiveKey}
          items={items}
          destroyOnHidden
          size="large"
        />
      </div>
    </div>
  );
}
