'use client';

import React from 'react';
import { UserOutlined } from '@ant-design/icons';
import UsersTab from '@/app/dashboard/rbac/components/UsersTab';
import PageHeader from '@/components/admin/PageHeader';

/**
 * Trang Quản lý Người dùng.
 * Dùng chung UsersTab (nguồn duy nhất) với tab Users trong RBAC: CRUD + gán quyền.
 */
export default function UsersPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<UserOutlined />}
        title="Quản lý Người dùng"
        description="Thêm, sửa, khóa, xóa tài khoản và gán/thu hồi Role cho người dùng."
      />

      <UsersTab />
    </div>
  );
}
