'use client';

import React from 'react';
import { Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import UsersTab from '@/app/dashboard/rbac/components/UsersTab';

const { Title, Text } = Typography;

/**
 * Trang Quản lý Người dùng.
 * Dùng chung UsersTab (nguồn duy nhất) với tab Users trong RBAC: CRUD + gán quyền.
 */
export default function UsersPage() {
  return (
    <div className="space-y-6">
      <div>
        <Title level={3} className="!mb-1 !text-slate-800 flex items-center gap-2">
          <UserOutlined className="text-indigo-600" />
          Quản lý Người dùng
        </Title>
        <Text className="text-slate-500">
          Thêm, sửa, khóa, xóa tài khoản và gán/thu hồi Role cho người dùng.
        </Text>
      </div>

      <UsersTab />
    </div>
  );
}
