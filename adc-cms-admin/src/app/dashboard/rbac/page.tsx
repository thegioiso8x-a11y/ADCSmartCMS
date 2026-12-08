'use client';

import React, { useState } from 'react';
import { Tabs } from 'antd';
import type { TabsProps } from 'antd';
import { SafetyCertificateOutlined, TeamOutlined, KeyOutlined } from '@ant-design/icons';
import RolesTab from './components/RolesTab';
import UsersTab from './components/UsersTab';
import PageHeader from '@/components/admin/PageHeader';

/**
 * Trang Phân quyền (RBAC) - /dashboard/rbac
 * ----------------------------------------
 * 2 tab:
 *  - Roles: danh sách role (toàn hệ thống + của site), tạo/xóa role.
 *  - Users: danh sách user, gán/thu hồi role.
 */
export default function RbacPage() {
  const [activeKey, setActiveKey] = useState('roles');

  const items: TabsProps['items'] = [
    {
      key: 'roles',
      label: (
        <span className="flex items-center gap-2 font-medium">
          <KeyOutlined />
          Roles
        </span>
      ),
      children: <RolesTab />,
    },
    {
      key: 'users',
      label: (
        <span className="flex items-center gap-2 font-medium">
          <TeamOutlined />
          Users
        </span>
      ),
      children: <UsersTab />,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<SafetyCertificateOutlined />}
        title="Phân quyền (RBAC)"
        description="Quản lý Role và gán quyền cho người dùng theo mô hình phân quyền 4 cấp."
      />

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
