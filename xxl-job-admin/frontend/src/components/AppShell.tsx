import {
  BookOutlined,
  ClockCircleOutlined,
  CloudServerOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  GithubOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  QuestionCircleOutlined,
  RollbackOutlined,
  SearchOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Button,
  Dropdown,
  Form,
  Input,
  Layout,
  Menu,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { MenuProps } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { updatePasswordApi } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { usePortalTheme } from '../contexts/ThemeContext';
import { CommandPalette } from './CommandPalette';
import { LanguageSwitcherControl, ThemeSwitcherControl } from './ThemeLangControls';
import { XxlJobLogo } from './XxlJobLogo';

const { Header, Sider, Content } = Layout;

export function AppShell() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { me, isAdmin, contextPath, logout } = useAuth();
  const { resolvedSurface } = usePortalTheme();
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdSubmitting, setPwdSubmitting] = useState(false);
  const [pwdForm] = Form.useForm();

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selectedKey = useMemo(() => {
    if (location.pathname.startsWith('/jobs')) return '/jobs';
    if (location.pathname.startsWith('/logs')) return '/logs';
    if (location.pathname.startsWith('/executors')) return '/executors';
    if (location.pathname.startsWith('/users')) return '/users';
    return '/dashboard';
  }, [location.pathname]);

  const navItems = useMemo<MenuProps['items']>(() => {
    const base: MenuProps['items'] = [
      {
        key: '/dashboard',
        icon: <DashboardOutlined />,
        label: <span data-testid="nav-dashboard">{t('nav.dashboard')}</span>,
      },
      {
        key: '/jobs',
        icon: <ClockCircleOutlined />,
        label: <span data-testid="nav-jobs">{t('nav.jobs')}</span>,
      },
      {
        key: '/logs',
        icon: <FileSearchOutlined />,
        label: <span data-testid="nav-logs">{t('nav.logs')}</span>,
      },
    ];

    if (isAdmin) {
      base.push(
        {
          key: '/executors',
          icon: <CloudServerOutlined />,
          label: <span data-testid="nav-executors">{t('nav.executors')}</span>,
        },
        {
          key: '/users',
          icon: <TeamOutlined />,
          label: <span data-testid="nav-users">{t('nav.users')}</span>,
        },
      );
    }

    return base;
  }, [isAdmin, t]);

  const helpMenuItems: MenuProps['items'] = [
    {
      key: 'docs',
      icon: <BookOutlined />,
      label: (
        <a
          href="https://www.xuxueli.com/xxl-job/"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="help-official-docs"
        >
          {t('header.officialDocs')}
        </a>
      ),
    },
    {
      key: 'github',
      icon: <GithubOutlined />,
      label: (
        <a
          href="https://github.com/xuxueli/xxl-job"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="help-github-link"
        >
          {t('header.githubRepo')}
        </a>
      ),
    },
    { type: 'divider' },
    {
      key: 'shortcuts',
      icon: <KeyOutlined />,
      label: <span data-testid="help-shortcuts-btn">{t('header.shortcuts')}</span>,
      onClick: () => setShortcutsOpen(true),
    },
    ...(me?.version
      ? [
          { type: 'divider' as const },
          {
            key: 'version-info',
            disabled: true,
            label: (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                XXL-JOB v{me.version}
              </Typography.Text>
            ),
          },
        ]
      : []),
  ];

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'role-info',
      disabled: true,
      label: (
        <div className="flex flex-col py-0.5">
          <Typography.Text strong>{me?.username || '-'}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isAdmin ? t('header.adminRole') : t('header.normalRole')}
          </Typography.Text>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'change-password',
      icon: <KeyOutlined />,
      label: <span data-testid="menu-change-password">{t('header.changePassword')}</span>,
      onClick: () => {
        pwdForm.resetFields();
        setPwdOpen(true);
      },
    },
    {
      key: 'sign-out',
      icon: <LogoutOutlined />,
      danger: true,
      label: <span data-testid="menu-sign-out">{t('header.signOut')}</span>,
      onClick: async () => {
        const ok = await logout();
        if (ok) {
          message.success(t('auth.loggedOut'));
        } else {
          message.warning(t('common.operationFailed'));
        }
      },
    },
  ];

  const handlePasswordSubmit = async () => {
    let values: { oldPassword: string; newPassword: string };
    try {
      values = await pwdForm.validateFields();
    } catch {
      return;
    }
    setPwdSubmitting(true);
    try {
      await updatePasswordApi(values.oldPassword, values.newPassword);
      message.success(t('auth.passwordUpdated'));
      setPwdOpen(false);
      pwdForm.resetFields();
      await logout();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setPwdSubmitting(false);
    }
  };

  const legacyUrl = `${contextPath || ''}/`;
  const isGlass = resolvedSurface === 'glass';

  const legacyLinkEl = (
    <a
      href={legacyUrl}
      data-testid="legacy-ui-link"
      className="flex items-center gap-2.5 w-full px-3 py-2 rounded-md text-sm transition-colors no-underline"
      style={{
        color: token.colorTextSecondary,
        justifyContent: collapsed ? 'center' : 'flex-start',
      }}
    >
      <RollbackOutlined />
      {!collapsed && <span className="truncate">{t('nav.backToLegacy')}</span>}
    </a>
  );

  return (
    <Layout className="min-h-screen xxl-shell-layout">
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={228}
        collapsedWidth={68}
        className={isGlass ? 'xxl-glass-sider' : undefined}
        style={{
          background: isGlass ? undefined : token.colorBgContainer,
          borderRight: `1px solid ${token.colorBorderSecondary}`,
          position: 'sticky',
          top: 0,
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div className="flex flex-col h-full">
          {/* Brand */}
          <div
            className="h-14 px-4 flex items-center shrink-0"
            style={{
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
              justifyContent: collapsed ? 'center' : 'flex-start',
            }}
          >
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-2 bg-transparent border-0 p-0 cursor-pointer overflow-hidden"
            >
              <XxlJobLogo size={28} showText={!collapsed} />
            </button>
          </div>

          {/* Nav Menu */}
          <div className="flex-1 overflow-y-auto py-2 px-2">
            <Menu
              mode="inline"
              selectedKeys={[selectedKey]}
              items={navItems}
              onClick={({ key }) => navigate(key)}
              style={{
                borderInlineEnd: 0,
                background: 'transparent',
              }}
            />
          </div>

          {/* Bottom-left Sider footer: Back to Legacy */}
          <div
            className="p-2 shrink-0"
            style={{ borderTop: `1px solid ${token.colorBorderSecondary}` }}
          >
            {collapsed ? (
              <Tooltip title={t('nav.backToLegacy')} placement="right">
                {legacyLinkEl}
              </Tooltip>
            ) : (
              legacyLinkEl
            )}
          </div>
        </div>
      </Sider>

      <Layout style={{ background: 'transparent' }}>
        <Header
          className={`flex items-center justify-between px-4 sticky top-0 z-20 ${isGlass ? 'xxl-glass-header' : ''}`}
          style={{
            height: 56,
            lineHeight: '56px',
            background: isGlass ? undefined : token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Space size="middle">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed((c) => !c)}
              data-testid="sider-collapse-btn"
              aria-label={t('header.toggleSidebar')}
            />
            <Button
              type="default"
              onClick={() => setCmdOpen(true)}
              data-testid="cmd-k-trigger"
              className="flex items-center gap-3"
              style={{
                width: 248,
                justifyContent: 'space-between',
                color: token.colorTextTertiary,
                background: token.colorFillQuaternary,
              }}
            >
              <Space size={8}>
                <SearchOutlined />
                <span className="text-xs truncate">{t('header.searchPlaceholder')}</span>
              </Space>
              <Tag style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px' }}>⌘K</Tag>
            </Button>
          </Space>

          <Space size={4}>
            <Dropdown menu={{ items: helpMenuItems }} trigger={['click']} placement="bottomRight">
              <Tooltip title={t('header.help')}>
                <Button
                  type="text"
                  icon={<QuestionCircleOutlined />}
                  data-testid="header-help-btn"
                  aria-label={t('header.help')}
                />
              </Tooltip>
            </Dropdown>

            <ThemeSwitcherControl />
            <LanguageSwitcherControl />

            <Dropdown menu={{ items: userMenuItems }} trigger={['click']} placement="bottomRight">
              <Button
                type="text"
                data-testid="user-menu-btn"
                className="flex items-center gap-2 px-2"
              >
                <Avatar
                  size={26}
                  icon={<UserOutlined />}
                  style={{ backgroundColor: token.colorPrimary }}
                />
                <span className="text-sm font-medium max-w-28 truncate">
                  {me?.username || t('header.defaultUser')}
                </span>
              </Button>
            </Dropdown>
          </Space>
        </Header>

        <Content className="p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </Content>
      </Layout>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Keyboard Shortcuts Modal */}
      <Modal
        open={shortcutsOpen}
        onCancel={() => setShortcutsOpen(false)}
        footer={null}
        title={t('shortcuts.title')}
        width={420}
      >
        <div className="flex flex-col gap-3 py-2" data-testid="shortcuts-modal">
          {[
            { label: t('shortcuts.commandPalette'), keys: ['⌘ / Ctrl', 'K'] },
            { label: t('shortcuts.saveCode'), keys: ['⌘ / Ctrl', 'S'] },
            { label: t('shortcuts.modalSubmit'), keys: ['Enter'] },
            { label: t('shortcuts.closeModal'), keys: ['Esc'] },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between">
              <Typography.Text>{row.label}</Typography.Text>
              <Space size={4}>
                {row.keys.map((k) => (
                  <Tag key={k} className="xxl-mono" style={{ marginInlineEnd: 0 }}>
                    {k}
                  </Tag>
                ))}
              </Space>
            </div>
          ))}
        </div>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        open={pwdOpen}
        onCancel={() => setPwdOpen(false)}
        onOk={handlePasswordSubmit}
        confirmLoading={pwdSubmitting}
        title={t('header.changePassword')}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <div data-testid="change-password-modal">
          <Form
            form={pwdForm}
            layout="vertical"
            className="mt-4"
            onFinish={() => void handlePasswordSubmit()}
          >
            <button type="submit" hidden />
            <Form.Item
              name="oldPassword"
              label={t('auth.oldPassword')}
              rules={[{ required: true }]}
            >
              <Input.Password
                maxLength={20}
                data-testid="pwd-old-input"
                autoComplete="current-password"
              />
            </Form.Item>
            <Form.Item
              name="newPassword"
              label={t('auth.newPassword')}
              rules={[
                { required: true },
                { min: 4, max: 20, message: t('auth.passwordLengthRule') },
              ]}
            >
              <Input.Password
                maxLength={20}
                data-testid="pwd-new-input"
                autoComplete="new-password"
              />
            </Form.Item>
            <Form.Item
              name="confirmPassword"
              label={t('auth.confirmPassword')}
              dependencies={['newPassword']}
              rules={[
                { required: true },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('newPassword') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t('auth.passwordMismatch')));
                  },
                }),
              ]}
            >
              <Input.Password
                maxLength={20}
                data-testid="pwd-confirm-input"
                autoComplete="new-password"
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>
    </Layout>
  );
}
