import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Result,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createUser, deleteUser, fetchBootstrap, fetchUsersPage, updateUser } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import type { XxlJobGroup, XxlJobUser } from '../types/api';

interface UserFormValues {
  username: string;
  password?: string;
  role: number;
  permissionIds?: number[];
}

export function UsersPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { me, isAdmin } = useAuth();

  const [usernameInput, setUsernameInput] = useState('');
  const [roleFilter, setRoleFilter] = useState<number>(-1);
  const [appliedUsername, setAppliedUsername] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<XxlJobUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<UserFormValues>();
  const watchedRole = Form.useWatch('role', form);

  const { data: bootstrap } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: fetchBootstrap,
    enabled: isAdmin,
  });

  const allGroups = bootstrap?.allJobGroups ?? bootstrap?.jobGroups ?? [];
  const groupMap = useMemo(() => {
    const m = new Map<number, XxlJobGroup>();
    for (const g of allGroups) m.set(g.id, g);
    return m;
  }, [allGroups]);

  const {
    data: usersPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['users', page, pageSize, appliedUsername, roleFilter],
    enabled: isAdmin,
    queryFn: () =>
      fetchUsersPage({
        offset: (page - 1) * pageSize,
        pagesize: pageSize,
        username: appliedUsername,
        role: roleFilter,
      }),
  });

  if (!isAdmin) {
    return <Result status="403" title="403" subTitle={t('auth.accessDenied')} />;
  }

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({
      username: '',
      password: '',
      role: 0,
      permissionIds: [],
    });
    setModalOpen(true);
  };

  const openEdit = (record: XxlJobUser) => {
    setEditing(record);
    const ids = (record.permission ?? '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    form.setFieldsValue({
      username: record.username,
      password: '',
      role: record.role,
      permissionIds: ids,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    let values: UserFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const permission =
        values.role === 1 ? '' : (values.permissionIds ?? []).map(String).join(',');
      if (editing) {
        await updateUser({
          id: editing.id,
          username: editing.username,
          password: values.password?.trim() || '',
          role: values.role,
          permission,
        });
      } else {
        await createUser({
          username: values.username.trim(),
          password: values.password?.trim() || '',
          role: values.role,
          permission,
        });
      }
      message.success(t('common.operationSuccess'));
      setModalOpen(false);
      void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: XxlJobUser) => {
    try {
      await deleteUser(record.id);
      message.success(t('common.operationSuccess'));
      void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    }
  };

  const handleSearch = () => {
    setPage(1);
    setAppliedUsername(usernameInput.trim());
  };

  const handleReset = () => {
    setUsernameInput('');
    setRoleFilter(-1);
    setAppliedUsername('');
    setPage(1);
  };

  const columns: ColumnsType<XxlJobUser> = [
    {
      title: t('common.id'),
      dataIndex: 'id',
      width: 72,
      render: (id: number) => <span className="xxl-mono">#{id}</span>,
    },
    {
      title: t('users.colUsername'),
      dataIndex: 'username',
      width: 180,
      render: (username: string) => (
        <Space size={6}>
          <Typography.Text strong copyable={{ text: username }}>
            {username}
          </Typography.Text>
          {username === me?.username && (
            <Tag color="blue" style={{ fontSize: 11 }}>
              {t('users.youBadge')}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('users.colRole'),
      dataIndex: 'role',
      width: 140,
      render: (role: number) =>
        role === 1 ? (
          <Tag color="gold">{t('users.roleAdmin')}</Tag>
        ) : (
          <Tag>{t('users.roleNormal')}</Tag>
        ),
    },
    {
      title: t('users.colPermission'),
      dataIndex: 'permission',
      render: (perm: string | null | undefined, record) => {
        if (record.role === 1) {
          return <Tag color="green">{t('users.allAccess')}</Tag>;
        }
        const ids = (perm ?? '')
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0);
        if (ids.length === 0) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('users.noPermissions')}
            </Typography.Text>
          );
        }
        return (
          <Space size={4} wrap>
            {ids.map((id) => {
              const g = groupMap.get(id);
              return (
                <Tag key={id} style={{ marginInlineEnd: 0 }}>
                  {g ? g.name : `#${id}`}
                </Tag>
              );
            })}
          </Space>
        );
      },
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 120,
      fixed: 'right',
      render: (_, record) => {
        const isSelf = record.username === me?.username;
        return (
          <Space size="small">
            <Tooltip title={isSelf ? t('users.selfEditDisabled') : t('common.edit')}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                disabled={isSelf}
                onClick={() => openEdit(record)}
                data-testid={`user-edit-btn-${record.id}`}
              />
            </Tooltip>
            {isSelf ? (
              <Tooltip title={t('users.selfEditDisabled')}>
                <Button
                  type="text"
                  size="small"
                  danger
                  disabled
                  icon={<DeleteOutlined />}
                  data-testid={`user-delete-btn-${record.id}`}
                />
              </Tooltip>
            ) : (
              <Popconfirm
                title={t('common.confirmDeleteTitle')}
                description={t('users.deleteConfirm', { username: record.username })}
                onConfirm={() => void handleDelete(record)}
                okButtonProps={{ danger: true }}
              >
                <Tooltip title={t('common.delete')}>
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    data-testid={`user-delete-btn-${record.id}`}
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="users-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('users.title')}
        </Typography.Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void refetch()}
            data-testid="users-refresh-btn"
          >
            {t('common.refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreate}
            data-testid="users-create-btn"
          >
            {t('users.createUser')}
          </Button>
        </Space>
      </div>

      <Card styles={{ body: { padding: '16px 20px' } }}>
        <Space wrap size="middle">
          <Input
            style={{ width: 220 }}
            placeholder={t('users.searchUsername')}
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="users-filter-username"
          />
          <Select
            style={{ width: 150 }}
            value={roleFilter}
            onChange={(val) => {
              setRoleFilter(val);
              setPage(1);
            }}
            data-testid="users-filter-role"
            options={[
              { value: -1, label: t('users.roleAll') },
              { value: 1, label: t('users.roleAdmin') },
              { value: 0, label: t('users.roleNormal') },
            ]}
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            onClick={handleSearch}
            data-testid="users-search-btn"
          >
            {t('common.search')}
          </Button>
          <Button onClick={handleReset} data-testid="users-reset-btn">
            {t('common.reset')}
          </Button>
        </Space>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<XxlJobUser>
          rowKey="id"
          columns={columns}
          dataSource={usersPage?.data ?? []}
          loading={isLoading}
          scroll={{ x: 840 }}
          data-testid="users-table"
          pagination={{
            current: page,
            pageSize,
            total: usersPage?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => t('common.totalItems', { total }),
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
          }}
        />
      </Card>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        destroyOnClose
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        title={editing ? t('users.editUser') : t('users.createUser')}
      >
        <div data-testid="user-form-modal">
          <Form<UserFormValues>
            form={form}
            layout="vertical"
            className="mt-4"
            onFinish={() => void handleSubmit()}
          >
            <button type="submit" hidden />
            <Form.Item
              name="username"
              label={t('users.colUsername')}
              rules={[
                { required: true, whitespace: true },
                { min: 4, max: 20, message: t('users.usernameRule') },
                { pattern: /^[a-z][a-z0-9]*$/, message: t('users.usernamePatternRule') },
              ]}
            >
              <Input
                disabled={Boolean(editing)}
                maxLength={20}
                placeholder={t('users.usernamePlaceholder')}
                data-testid="user-form-username"
              />
            </Form.Item>

            <Form.Item
              name="password"
              label={t('auth.password')}
              rules={[
                ...(editing ? [] : [{ required: true, whitespace: true }]),
                {
                  validator(_, value?: string) {
                    const trimmed = (value ?? '').trim();
                    if (!trimmed) return Promise.resolve();
                    if (trimmed.length >= 4 && trimmed.length <= 20) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t('auth.passwordLengthRule')));
                  },
                },
              ]}
            >
              <Input.Password
                maxLength={20}
                autoComplete="new-password"
                placeholder={
                  editing
                    ? t('users.passwordEditPlaceholder')
                    : t('users.passwordCreatePlaceholder')
                }
                data-testid="user-form-password"
              />
            </Form.Item>

            <Form.Item name="role" label={t('users.colRole')} rules={[{ required: true }]}>
              <Radio.Group data-testid="user-form-role">
                <Radio value={0}>{t('users.roleNormal')}</Radio>
                <Radio value={1}>{t('users.roleAdmin')}</Radio>
              </Radio.Group>
            </Form.Item>

            {watchedRole === 0 && (
              <Form.Item name="permissionIds" label={t('users.permissionsLabel')}>
                <Select
                  mode="multiple"
                  allowClear
                  placeholder={t('users.permissionsPlaceholder')}
                  data-testid="user-form-permissions"
                  options={allGroups.map((g) => ({
                    value: g.id,
                    label: `${g.name} (${g.appname})`,
                  }))}
                />
              </Form.Item>
            )}
          </Form>
        </div>
      </Modal>
    </div>
  );
}
