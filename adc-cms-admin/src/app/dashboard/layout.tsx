'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Avatar, Badge, Breadcrumb, Button, ConfigProvider, Drawer, Dropdown, Grid, Layout, Menu,
} from 'antd';
import type { BreadcrumbProps, MenuProps } from 'antd';
import {
  DashboardOutlined, FileTextOutlined, AppstoreOutlined, MenuOutlined,
  PictureOutlined, TeamOutlined, SettingOutlined,
  BellOutlined, ExportOutlined, LogoutOutlined,
  DatabaseOutlined, BuildOutlined, UserOutlined, SafetyCertificateOutlined,
  QuestionCircleOutlined, ShoppingCartOutlined, LayoutOutlined, MenuUnfoldOutlined,
} from '@ant-design/icons';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';

const { Header, Sider, Content } = Layout;
type MenuItem = Required<MenuProps>['items'][number];

interface NavTab {
  href: string;
  label: string;
}

const NAV_TABS: NavTab[] = [
  { href: '/dashboard', label: 'Tổng quan' },
  { href: '/dashboard/entries', label: 'Nội dung' },
  { href: '/dashboard/content-types', label: 'Cấu trúc dữ liệu' },
  { href: '/dashboard/media', label: 'Media' },
  { href: '/dashboard/themes', label: 'Giao diện' },
  { href: '/dashboard/menus', label: 'Menu' },
  { href: '/dashboard/page-builder', label: 'Page Builder' },
  { href: '/dashboard/ecommerce', label: 'E-commerce' },
  { href: '/dashboard/customers', label: 'Khách hàng' },
  { href: '/dashboard/users', label: 'Người dùng' },
  { href: '/dashboard/rbac', label: 'Phân quyền' },
  { href: '/dashboard/settings', label: 'Cài đặt' },
  { href: '/dashboard/help', label: 'Trợ giúp' },
];

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const screens = Grid.useBreakpoint();
  const isDesktop = screens.lg !== false;
  const [mobileOpen, setMobileOpen] = useState(false);

  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  useEffect(() => {
    if (!token && typeof window !== 'undefined' && !localStorage.getItem('access_token')) {
      router.push('/login');
    }
  }, [token, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    logout();
    router.push('/login');
  };

  const menuItems: MenuItem[] = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Dashboard' },
    {
      key: 'content-media',
      icon: <FileTextOutlined />,
      label: 'Nội dung & Media',
      children: [
        { key: '/dashboard/entries', icon: <FileTextOutlined />, label: 'Quản lý Nội dung' },
        { key: '/dashboard/media', icon: <PictureOutlined />, label: 'Thư viện Media' },
      ],
    },
    {
      key: 'structure-ui',
      icon: <AppstoreOutlined />,
      label: 'Cấu trúc & Giao diện',
      children: [
        { key: '/dashboard/content-types', icon: <DatabaseOutlined />, label: 'Cấu trúc dữ liệu' },
        { key: '/dashboard/themes', icon: <LayoutOutlined />, label: 'Quản lý Giao diện' },
        { key: '/dashboard/menus', icon: <MenuOutlined />, label: 'Quản lý Menu' },
        { key: '/dashboard/page-builder', icon: <BuildOutlined />, label: 'Page Builder' },
      ],
    },
    {
      key: 'commerce',
      icon: <ShoppingCartOutlined />,
      label: 'Thương mại',
      children: [
        { key: '/dashboard/ecommerce', icon: <ShoppingCartOutlined />, label: 'E-commerce' },
        { key: '/dashboard/customers', icon: <TeamOutlined />, label: 'Khách hàng' },
      ],
    },
    {
      key: 'system-security',
      icon: <SettingOutlined />,
      label: 'Hệ thống & Bảo mật',
      children: [
        { key: '/dashboard/settings', icon: <SettingOutlined />, label: 'Cài đặt (Settings)' },
        { key: '/dashboard/users', icon: <UserOutlined />, label: 'User Management' },
        { key: '/dashboard/rbac', icon: <SafetyCertificateOutlined />, label: 'Phân quyền (RBAC)' },
      ],
    },
    { key: '/dashboard/help', icon: <QuestionCircleOutlined />, label: 'Trợ giúp' },
  ];

  const activeTab = useMemo(
    () => NAV_TABS.find((tab) => isTabActive(pathname, tab.href)),
    [pathname]
  );

  const breadcrumbItems: BreadcrumbProps['items'] = useMemo(() => {
    const items: NonNullable<BreadcrumbProps['items']> = [
      { title: <Link href="/dashboard">Quản trị</Link> },
    ];
    items.push({ title: activeTab ? activeTab.label : 'Tổng quan' });
    return items;
  }, [activeTab]);

  const userMenu: MenuProps = {
    items: [
      { key: 'account', icon: <UserOutlined />, label: user?.email ?? 'Tài khoản', disabled: true },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'logout') handleLogout();
    },
  };

  const renderSidebar = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-100 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 shadow-sm shadow-indigo-200">
          <span className="text-lg font-bold text-white">D</span>
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold leading-tight text-slate-800">Dynamic CMS</div>
          <div className="truncate text-[10px] font-semibold tracking-wider text-indigo-500">
            HOMEDEN ENTERPRISE
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        <Menu
          mode="inline"
          selectedKeys={[pathname]}
          defaultOpenKeys={['content-media', 'structure-ui', 'commerce', 'system-security']}
          items={menuItems}
          className="!border-e-0 text-[13px] font-medium"
          onClick={({ key }) => {
            if (key.startsWith('/')) router.push(key);
          }}
        />
      </div>

      <div className="shrink-0 border-t border-slate-100 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar size={32} style={{ backgroundColor: '#eef2ff', color: '#4f46e5', fontWeight: 700 }}>
              {(user?.fullName ?? 'A').charAt(0).toUpperCase()}
            </Avatar>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-slate-700">
                {user?.fullName ?? 'admin'}
              </div>
              <div className="truncate text-[11px] text-slate-400">{user?.email ?? 'admin@test.com'}</div>
            </div>
          </div>
          <Button type="text" size="small" danger icon={<LogoutOutlined />} onClick={handleLogout} title="Đăng xuất" />
        </div>
      </div>
    </div>
  );

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#4f46e5',
          borderRadius: 6,
          colorBgLayout: '#f8fafc',
        },
        components: {
          Layout: { siderBg: '#ffffff', headerBg: '#ffffff', bodyBg: '#f8fafc' },
          Menu: {
            itemSelectedBg: '#eef2ff',
            itemSelectedColor: '#4f46e5',
            itemHeight: 38,
            itemBorderRadius: 6,
            itemMarginInline: 8,
            iconSize: 14,
          },
        },
      }}
    >
      <Layout className="min-h-screen bg-[#f8fafc]">
        {isDesktop ? (
          <Sider
            width={260}
            theme="light"
            className="shrink-0 border-r border-slate-200"
            style={{ position: 'sticky', top: 0, height: '100vh', background: '#fff' }}
          >
            {renderSidebar()}
          </Sider>
        ) : null}

        <Layout className="min-w-0">
          <Header
            className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white"
            style={{ padding: '0 20px' }}
          >
            <div className="flex min-w-0 items-center gap-2">
              {!isDesktop ? (
                <Button
                  type="text"
                  icon={<MenuUnfoldOutlined />}
                  onClick={() => setMobileOpen(true)}
                  aria-label="Mở menu"
                />
              ) : null}
              <Breadcrumb items={breadcrumbItems} className="text-sm" />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 md:flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span className="text-[11px] font-semibold text-emerald-600">System Ready</span>
              </div>
              <Link href="/" target="_blank">
                <Button icon={<ExportOutlined />} className="hidden sm:inline-flex">
                  Xem Website
                </Button>
              </Link>
              <Badge dot color="red" offset={[-2, 2]}>
                <Button
                  type="text"
                  shape="circle"
                  icon={<BellOutlined className="text-lg text-slate-600" />}
                />
              </Badge>
              <Dropdown menu={userMenu} placement="bottomRight" trigger={['click']}>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-2.5 transition-colors hover:bg-slate-50"
                >
                  <Avatar size={28} style={{ backgroundColor: '#eef2ff', color: '#4f46e5', fontWeight: 700 }}>
                    {(user?.fullName ?? 'A').charAt(0).toUpperCase()}
                  </Avatar>
                  <span className="hidden max-w-[120px] truncate text-sm font-medium text-slate-700 lg:inline">
                    {user?.fullName ?? 'admin'}
                  </span>
                </button>
              </Dropdown>
            </div>
          </Header>

          {/* Thanh tab ngang đầu trang */}
          <nav className="sticky top-16 z-30 border-b border-slate-200 bg-white">
            <div className="mx-auto flex w-full max-w-[1440px] items-center gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {NAV_TABS.map((tab) => {
                const active = isTabActive(pathname, tab.href);
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`relative shrink-0 border-b-2 px-3 py-3 text-[13px] font-medium transition-colors ${
                      active
                        ? 'border-indigo-600 text-slate-900'
                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </nav>

          <Content className="min-h-[calc(100vh-8rem)] bg-[#f8fafc] px-4 py-5 sm:px-6">
            <div className="mx-auto w-full max-w-[1440px] space-y-4">{children}</div>
          </Content>
        </Layout>

        <Drawer
          placement="left"
          width={280}
          open={!isDesktop && mobileOpen}
          onClose={() => setMobileOpen(false)}
          closable={false}
          styles={{ body: { padding: 0 } }}
        >
          {renderSidebar()}
        </Drawer>
      </Layout>
    </ConfigProvider>
  );
}
