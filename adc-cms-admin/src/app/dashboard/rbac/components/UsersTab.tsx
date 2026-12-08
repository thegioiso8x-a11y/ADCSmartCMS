'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Tag, Button, Modal, Form, Select, Input, Switch, Space, message, Empty, Popconfirm, Avatar,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  UserAddOutlined, ReloadOutlined, SafetyCertificateOutlined, PlusOutlined, EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import type { Role, UserRow } from '@/lib/types';
import DataToolbar from '@/components/admin/DataToolbar';
import DataTable from '@/components/admin/DataTable';
import RecordDetails from '@/components/admin/RecordDetails';

// ============================================================================
// Types
// ============================================================================

export type { UserRow } from '@/lib/types';

interface AssignRoleFormValues {
  roleId: string;
}

interface CreateUserFormValues {
  email: string;
  password: string;
  fullName: string;
  isSuperAdmin: boolean;
  isActive: boolean;
}

interface UpdateUserFormValues {
  fullName?: string;
  password?: string;
  isSuperAdmin: boolean;
  isActive: boolean;
}

// ============================================================================
// Helpers (phòng vệ: API có thể trả mảng trực tiếp hoặc bọc trong object)
// ============================================================================

/** Chuẩn hóa response danh sách role về Role[] an toàn. */
function toRoleArray(data: unknown): Role[] {
  if (Array.isArray(data)) return data as Role[];
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['items', 'roles', 'data', 'result']) {
      const v = obj[key];
      if (Array.isArray(v)) return v as Role[];
    }
  }
  return [];
}

/** Chuẩn hóa response danh sách user về UserRow[] an toàn. */
function toUserArray(data: unknown): UserRow[] {
  if (Array.isArray(data)) return data as UserRow[];
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['items', 'users', 'data', 'result']) {
      const v = obj[key];
      if (Array.isArray(v)) return v as UserRow[];
    }
  }
  return [];
}

/**
 * Chuẩn hóa response role_code của user về string[].
 * Backend trả: { userId, siteId, roles: ["editor", ...] } -> phải lấy .roles.
 */
function toRoleCodeArray(data: unknown): string[] {
  if (Array.isArray(data)) {
    return data.filter((x): x is string => typeof x === 'string');
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['roles', 'items', 'data', 'result']) {
      const v = obj[key];
      if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
    }
  }
  return [];
}

/** Lấy message lỗi từ response API. */
function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { error?: string } } };
  return e?.response?.data?.error || fallback;
}

// ============================================================================
// Component — nguồn duy nhất cho quản lý user (CRUD + gán quyền)
// ============================================================================

export default function UsersTab() {
  const siteId = useAuthStore((state) => state.siteId);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);

  // Map userId -> danh sách roleCode đã gán (tải từ API).
  const [userRoles, setUserRoles] = useState<Record<string, string[]>>({});

  // Modal gán quyền
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<AssignRoleFormValues>();

  // Modal thêm / sửa / xóa user
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm] = Form.useForm<CreateUserFormValues>();

  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [updating, setUpdating] = useState(false);
  const [editForm] = Form.useForm<UpdateUserFormValues>();

  /** Tải danh sách user (GET /api/users). */
  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await api.get<unknown>('/api/users');
      setUsers(toUserArray(res.data));
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Không tải được danh sách người dùng'));
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  }, []);

  /** Tải danh sách role (toàn hệ thống + của site). */
  const loadRoles = useCallback(async () => {
    if (!siteId) return;
    setRolesLoading(true);
    try {
      const res = await api.get<unknown>('/api/rbac/roles', { params: { siteId } });
      setRoles(toRoleArray(res.data));
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Không tải được danh sách Role'));
      setRoles([]);
    } finally {
      setRolesLoading(false);
    }
  }, [siteId]);

  /** Tải role_code của từng user (GET /api/rbac/users/{userId}/roles). */
  const loadUserRoles = useCallback(async () => {
    if (!siteId || users.length === 0) return;
    const results = await Promise.all(
      users.map(async (u) => {
        try {
          const res = await api.get<unknown>(`/api/rbac/users/${u.id}/roles`, { params: { siteId } });
          return [u.id, toRoleCodeArray(res.data)] as const;
        } catch {
          return [u.id, [] as string[]] as const;
        }
      })
    );
    setUserRoles(Object.fromEntries(results));
  }, [siteId, users]);

  useEffect(() => {
    loadUsers();
    loadRoles();
  }, [loadUsers, loadRoles]);

  useEffect(() => {
    loadUserRoles();
  }, [loadUserRoles]);

  // ----- CRUD user -----

  const openCreate = () => {
    createForm.resetFields();
    createForm.setFieldsValue({ isSuperAdmin: false, isActive: true });
    setCreateOpen(true);
  };

  /** POST /api/users */
  const handleCreate = async () => {
    let values: CreateUserFormValues;
    try {
      values = await createForm.validateFields();
    } catch {
      return;
    }

    setCreating(true);
    try {
      await api.post('/api/users', {
        email: values.email.trim(),
        password: values.password,
        fullName: values.fullName.trim(),
        isSuperAdmin: values.isSuperAdmin,
        isActive: values.isActive,
      });
      message.success('Tạo người dùng thành công');
      setCreateOpen(false);
      await loadUsers();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response?.status;
      message.error(status === 409 ? 'Email này đã tồn tại.' : apiErrorMessage(err, 'Tạo người dùng thất bại'));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (record: UserRow) => {
    setEditing(record);
    editForm.setFieldsValue({
      fullName: record.fullName,
      password: '',
      isSuperAdmin: record.isSuperAdmin,
      isActive: record.isActive,
    });
    setEditOpen(true);
  };

  /** PUT /api/users/{id} */
  const handleUpdate = async () => {
    if (!editing) return;
    let values: UpdateUserFormValues;
    try {
      values = await editForm.validateFields();
    } catch {
      return;
    }

    setUpdating(true);
    try {
      await api.put(`/api/users/${editing.id}`, {
        fullName: values.fullName?.trim() || null,
        password: values.password?.trim() || null,
        isSuperAdmin: values.isSuperAdmin,
        isActive: values.isActive,
      });
      message.success('Cập nhật người dùng thành công');
      setEditOpen(false);
      setEditing(null);
      await loadUsers();
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Cập nhật thất bại'));
    } finally {
      setUpdating(false);
    }
  };

  /** DELETE /api/users/{id} */
  const handleDelete = async (record: UserRow) => {
    try {
      await api.delete(`/api/users/${record.id}`);
      message.success('Đã xóa người dùng');
      await loadUsers();
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Xóa thất bại'));
    }
  };

  // ----- Gán / thu hồi role -----

  const openAssignRole = (record: UserRow) => {
    setEditingUser(record);
    form.resetFields();
    setModalOpen(true);
  };

  /** POST /api/rbac/users/{userId}/roles */
  const handleSubmit = async () => {
    if (!editingUser) return;
    let values: AssignRoleFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/api/rbac/users/${editingUser.id}/roles`, { roleId: values.roleId });
      message.success('Gán quyền thành công');
      setModalOpen(false);
      setEditingUser(null);
      await loadUserRoles();
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Gán quyền thất bại'));
    } finally {
      setSubmitting(false);
    }
  };

  /** DELETE /api/rbac/users/{userId}/roles/{roleId} */
  const handleRevoke = async (record: UserRow, roleId: string) => {
    try {
      await api.delete(`/api/rbac/users/${record.id}/roles/${roleId}`);
      message.success('Đã thu hồi quyền');
      await loadUserRoles();
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, 'Thu hồi quyền thất bại'));
    }
  };

  const columns: ColumnsType<UserRow> = [
    {
      title: 'Người dùng',
      key: 'user',
      render: (_, record) => (
        <Space size="middle">
          <Avatar style={{ backgroundColor: '#dbeafe', color: '#2563eb', fontWeight: 'bold' }}>
            {record.fullName.charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <div className="font-semibold text-slate-800">{record.fullName}</div>
            <div className="text-xs text-slate-500">{record.email}</div>
          </div>
        </Space>
      ),
    },
    {
      title: 'Loại tài khoản',
      dataIndex: 'isSuperAdmin',
      key: 'isSuperAdmin',
      width: 160,
      align: 'center',
      render: (v: boolean) =>
        v ? (
          <Tag color="purple" className="rounded-md">Super Admin</Tag>
        ) : (
          <Tag color="blue" className="rounded-md">Thành viên</Tag>
        ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 130,
      align: 'center',
      render: (v: boolean) => (
        <Tag color={v ? 'green' : 'default'} className="rounded-md">
          {v ? 'Hoạt động' : 'Đã khóa'}
        </Tag>
      ),
    },
    {
      title: 'Đăng nhập gần nhất',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      width: 170,
      render: (v?: string | null) =>
        v ? (
          <span className="text-slate-600">{dayjs(v).format('DD/MM/YYYY HH:mm')}</span>
        ) : (
          <span className="text-slate-400">Chưa đăng nhập</span>
        ),
    },
    {
      title: 'Roles đã gán',
      key: 'roles',
      render: (_, record) => {
        const codes = Array.isArray(userRoles[record.id]) ? userRoles[record.id] : [];
        if (codes.length === 0) return <span className="text-slate-400">—</span>;
        return (
          <Space size={4} wrap>
            {codes.map((code) => {
              const role = (Array.isArray(roles) ? roles : []).find((r) => r.roleCode === code);
              return (
                <Popconfirm
                  key={code}
                  title={`Thu hồi role "${code}"?`}
                  okText="Thu hồi"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => role && handleRevoke(record, role.id)}
                  disabled={!role}
                >
                  <Tag color="geekblue" className="rounded-md cursor-pointer">
                    {code}
                  </Tag>
                </Popconfirm>
              );
            })}
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 250,
      align: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" icon={<UserAddOutlined />} className="font-medium" onClick={() => openAssignRole(record)}>
            Gán quyền
          </Button>
          <Button type="link" icon={<EditOutlined />} className="font-medium" onClick={() => openEdit(record)}>
            Sửa
          </Button>
          <Popconfirm
            title="Xóa người dùng này?"
            description="Toàn bộ role đã gán của user cũng sẽ bị xóa."
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDelete(record)}
          >
            <Button type="link" danger icon={<DeleteOutlined />} className="font-medium">
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DataToolbar
        actions={
          <>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                loadUsers();
                loadRoles();
              }}
              loading={usersLoading || rolesLoading}
            >
              Tải lại
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} className="font-semibold">
              Thêm người dùng
            </Button>
          </>
        }
      />

      <DataTable<UserRow>
        rowKey="id"
        columns={columns}
        dataSource={Array.isArray(users) ? users : []}
        loading={usersLoading}
        emptyText={<Empty description="Chưa có người dùng nào" />}
        renderExpanded={(record) => (
          <RecordDetails
            items={[
              { label: 'Email', value: record.email },
              { label: 'Họ tên', value: record.fullName },
              { label: 'Super Admin', value: record.isSuperAdmin ? 'Có' : 'Không' },
              { label: 'Trạng thái', value: record.isActive ? 'Hoạt động' : 'Đã khóa' },
              {
                label: 'Đăng nhập gần nhất',
                value: record.lastLoginAt ? dayjs(record.lastLoginAt).format('DD/MM/YYYY HH:mm') : 'Chưa đăng nhập',
              },
              {
                label: 'Ngày tạo',
                value: record.createdAt ? dayjs(record.createdAt).format('DD/MM/YYYY HH:mm') : '—',
              },
              {
                label: 'Roles đã gán',
                value:
                  Array.isArray(userRoles[record.id]) && userRoles[record.id].length > 0 ? (
                    <Space size={4} wrap>
                      {userRoles[record.id].map((code) => (
                        <Tag key={code} color="purple" className="rounded-md">
                          {code}
                        </Tag>
                      ))}
                    </Space>
                  ) : (
                    '—'
                  ),
                wide: true,
              },
              {
                label: 'User ID',
                value: <span className="font-mono text-xs">{record.id}</span>,
                wide: true,
              },
            ]}
          />
        )}
        pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (t) => `Tổng ${t} người dùng` }}
      />

      {/* Modal gán quyền */}
      <Modal
        title={<span className="font-semibold">Gán quyền cho người dùng</span>}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          setEditingUser(null);
        }}
        onOk={handleSubmit}
        confirmLoading={submitting}
        okText="Gán quyền"
        cancelText="Hủy"
        width={520}
        destroyOnHidden
      >
        {editingUser ? (
          <div className="mb-4 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Người dùng</div>
            <div className="font-semibold text-slate-800">{editingUser.fullName}</div>
            <div className="text-xs text-slate-500">{editingUser.email}</div>
          </div>
        ) : null}

        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="roleId"
            label="Chọn Role"
            rules={[{ required: true, message: 'Vui lòng chọn Role' }]}
          >
            <Select
              placeholder="Chọn role cần gán"
              className="w-full"
              loading={rolesLoading}
              showSearch
              optionFilterProp="label"
              suffixIcon={<SafetyCertificateOutlined />}
              options={(Array.isArray(roles) ? roles : []).map((r) => ({
                label: `${r.roleName} (${r.roleCode})`,
                value: r.id,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal thêm người dùng */}
      <Modal
        title={<span className="font-semibold">Thêm người dùng mới</span>}
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={handleCreate}
        confirmLoading={creating}
        okText="Tạo mới"
        cancelText="Hủy"
        width={560}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" requiredMark="optional" className="mt-4">
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email không hợp lệ' },
            ]}
          >
            <Input placeholder="user@test.com" className="rounded-lg" />
          </Form.Item>
          <Form.Item
            name="fullName"
            label="Họ và tên"
            rules={[{ required: true, message: 'Vui lòng nhập họ tên' }]}
          >
            <Input placeholder="Nguyễn Văn A" className="rounded-lg" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu' },
              { min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự' },
            ]}
          >
            <Input.Password placeholder="Tối thiểu 6 ký tự" className="rounded-lg" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="isSuperAdmin" label="Super Admin" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="isActive" label="Kích hoạt" valuePropName="checked">
              <Switch />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* Modal sửa người dùng */}
      <Modal
        title={<span className="font-semibold">Sửa người dùng</span>}
        open={editOpen}
        onCancel={() => {
          setEditOpen(false);
          setEditing(null);
        }}
        onOk={handleUpdate}
        confirmLoading={updating}
        okText="Lưu thay đổi"
        cancelText="Hủy"
        width={560}
        destroyOnHidden
      >
        {editing ? (
          <div className="mb-4 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Email (không thể đổi)</div>
            <div className="font-mono font-semibold text-slate-800">{editing.email}</div>
          </div>
        ) : null}

        <Form form={editForm} layout="vertical" requiredMark="optional">
          <Form.Item name="fullName" label="Họ và tên">
            <Input placeholder="Nguyễn Văn A" className="rounded-lg" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Mật khẩu mới"
            extra="Để trống nếu không muốn đổi mật khẩu."
            rules={[{ min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự' }]}
          >
            <Input.Password placeholder="Tối thiểu 6 ký tự" className="rounded-lg" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="isSuperAdmin" label="Super Admin" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="isActive" label="Kích hoạt" valuePropName="checked">
              <Switch />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
