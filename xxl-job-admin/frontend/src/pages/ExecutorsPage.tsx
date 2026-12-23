import {
  CloudServerOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Popover,
  Radio,
  Result,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createExecutor, deleteExecutor, fetchExecutorsPage, updateExecutor } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import type { XxlJobGroup } from '../types/api';

interface ExecutorFormValues {
  appname: string;
  name: string;
  addressType: number;
  addressList?: string;
  accessToken?: string;
}

function isValidHttpUrl(item: string): boolean {
  if (!/^https?:\/\//i.test(item)) return false;
  try {
    const parsed = new URL(item);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ExecutorsPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [appnameInput, setAppnameInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [applied, setApplied] = useState({ appname: '', name: '' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [revealedTokens, setRevealedTokens] = useState<Record<number, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<XxlJobGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<ExecutorFormValues>();
  const watchedAddressType = Form.useWatch('addressType', form);

  const {
    data: executorsPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['executors', page, pageSize, applied.appname, applied.name],
    enabled: isAdmin,
    queryFn: () =>
      fetchExecutorsPage({
        offset: (page - 1) * pageSize,
        pagesize: pageSize,
        appname: applied.appname,
        name: applied.name,
      }),
  });

  if (!isAdmin) {
    return <Result status="403" title="403" subTitle={t('auth.accessDenied')} />;
  }

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({
      appname: '',
      name: '',
      addressType: 0,
      addressList: '',
      accessToken: '',
    });
    setModalOpen(true);
  };

  const openEdit = (record: XxlJobGroup) => {
    setEditing(record);
    form.setFieldsValue({
      appname: record.appname,
      name: record.name,
      addressType: record.addressType,
      addressList: record.addressList ?? '',
      accessToken: record.accessToken ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    let values: ExecutorFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const payload = {
        appname: values.appname.trim(),
        name: values.name.trim(),
        addressType: values.addressType,
        addressList:
          values.addressType === 1
            ? (values.addressList ?? '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .join(',')
            : '',
        accessToken: (values.accessToken ?? '').trim(),
      };
      if (editing) {
        await updateExecutor({ ...payload, id: editing.id });
      } else {
        await createExecutor(payload);
      }
      message.success(t('common.operationSuccess'));
      setModalOpen(false);
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: XxlJobGroup) => {
    try {
      await deleteExecutor(record.id);
      message.success(t('common.operationSuccess'));
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    }
  };

  const handleCopyToken = async (tokenStr: string) => {
    try {
      await navigator.clipboard.writeText(tokenStr);
      message.success(t('common.copied'));
    } catch {
      message.error(t('common.operationFailed'));
    }
  };

  const handleSearch = () => {
    setPage(1);
    setApplied({ appname: appnameInput.trim(), name: nameInput.trim() });
  };

  const handleReset = () => {
    setAppnameInput('');
    setNameInput('');
    setApplied({ appname: '', name: '' });
    setPage(1);
  };

  const columns: ColumnsType<XxlJobGroup> = [
    {
      title: t('common.id'),
      dataIndex: 'id',
      width: 72,
      render: (id: number) => <span className="xxl-mono">#{id}</span>,
    },
    {
      title: t('executors.colAppname'),
      dataIndex: 'appname',
      width: 260,
      render: (val: string) => (
        <Typography.Text code copyable={{ text: val }} className="xxl-mono whitespace-nowrap">
          {val}
        </Typography.Text>
      ),
    },
    {
      title: t('executors.colName'),
      dataIndex: 'name',
      render: (val: string) => <Typography.Text strong>{val}</Typography.Text>,
    },
    {
      title: t('executors.colAddressType'),
      dataIndex: 'addressType',
      width: 140,
      render: (type: number) =>
        type === 0 ? (
          <Tag color="blue">{t('executors.typeAuto')}</Tag>
        ) : (
          <Tag color="orange">{t('executors.typeManual')}</Tag>
        ),
    },
    {
      title: t('executors.colOnlineNodes'),
      key: 'nodes',
      width: 160,
      render: (_, record) => {
        const nodes = record.registryList ?? [];
        if (nodes.length === 0) {
          return <Tag>{t('executors.noNodes')}</Tag>;
        }
        return (
          <Popover
            title={t('jobs.onlineNodesTitle')}
            trigger="click"
            content={
              <div className="flex flex-col gap-1.5 min-w-52">
                {nodes.map((addr) => (
                  <div key={addr} className="xxl-mono text-xs flex items-center gap-2">
                    <Tag color="success" style={{ marginInlineEnd: 0 }}>
                      {t('jobs.nodeOnline')}
                    </Tag>
                    <Typography.Text copyable={{ text: addr }} className="xxl-mono text-xs">
                      {addr}
                    </Typography.Text>
                  </div>
                ))}
              </div>
            }
          >
            <Button
              size="small"
              type="link"
              icon={<CloudServerOutlined />}
              data-testid={`executor-nodes-btn-${record.id}`}
              style={{ paddingInline: 0 }}
            >
              {t('executors.nodesCount', { count: nodes.length })}
            </Button>
          </Popover>
        );
      },
    },
    {
      title: t('executors.colAccessToken'),
      dataIndex: 'accessToken',
      width: 220,
      render: (val: string | null | undefined, record) => {
        if (!val) {
          return <Typography.Text type="secondary">-</Typography.Text>;
        }
        const visible = Boolean(revealedTokens[record.id]);
        return (
          <Space size={4}>
            <Typography.Text className="xxl-mono text-xs">
              {visible ? val : '••••••••••••'}
            </Typography.Text>
            <Button
              type="text"
              size="small"
              icon={visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              onClick={() =>
                setRevealedTokens((prev) => ({ ...prev, [record.id]: !prev[record.id] }))
              }
              data-testid={`executor-token-toggle-${record.id}`}
            />
            <Button
              type="text"
              size="small"
              icon={<CopyOutlined />}
              onClick={() => void handleCopyToken(val)}
              data-testid={`executor-token-copy-${record.id}`}
            />
          </Space>
        );
      },
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Tooltip title={t('common.edit')}>
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEdit(record)}
              data-testid={`executor-edit-btn-${record.id}`}
            />
          </Tooltip>
          <Popconfirm
            title={t('common.confirmDeleteTitle')}
            description={t('executors.deleteConfirm', {
              name: record.name,
              appname: record.appname,
            })}
            onConfirm={() => void handleDelete(record)}
            okButtonProps={{ danger: true }}
          >
            <Tooltip title={t('common.delete')}>
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                data-testid={`executor-delete-btn-${record.id}`}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="executors-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('executors.title')}
        </Typography.Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void refetch()}
            data-testid="executors-refresh-btn"
          >
            {t('common.refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreate}
            data-testid="executors-create-btn"
          >
            {t('executors.createExecutor')}
          </Button>
        </Space>
      </div>

      <Card styles={{ body: { padding: '16px 20px' } }}>
        <Space wrap size="middle">
          <Input
            style={{ width: 220 }}
            placeholder={t('executors.searchAppname')}
            value={appnameInput}
            onChange={(e) => setAppnameInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="executors-filter-appname"
          />
          <Input
            style={{ width: 200 }}
            placeholder={t('executors.searchName')}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="executors-filter-name"
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            onClick={handleSearch}
            data-testid="executors-search-btn"
          >
            {t('common.search')}
          </Button>
          <Button onClick={handleReset} data-testid="executors-reset-btn">
            {t('common.reset')}
          </Button>
        </Space>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<XxlJobGroup>
          rowKey="id"
          columns={columns}
          dataSource={executorsPage?.data ?? []}
          loading={isLoading}
          scroll={{ x: 960 }}
          data-testid="executors-table"
          pagination={{
            current: page,
            pageSize,
            total: executorsPage?.total ?? 0,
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
        title={editing ? t('executors.editExecutor') : t('executors.createExecutor')}
      >
        <div data-testid="executor-form-modal">
          <Form<ExecutorFormValues>
            form={form}
            layout="vertical"
            className="mt-4"
            onFinish={() => void handleSubmit()}
          >
            <button type="submit" hidden />
            <Form.Item
              name="appname"
              label={t('executors.colAppname')}
              rules={[
                { required: true, whitespace: true },
                { min: 4, max: 64, message: t('executors.appnameRule') },
                { pattern: /^[a-z][a-z0-9-]*$/, message: t('executors.appnamePatternRule') },
              ]}
            >
              <Input
                disabled={Boolean(editing)}
                maxLength={64}
                className="xxl-mono"
                placeholder={t('executors.appnamePlaceholder')}
                data-testid="executor-form-appname"
              />
            </Form.Item>
            <Form.Item
              name="name"
              label={t('executors.colName')}
              rules={[
                { required: true, whitespace: true },
                { min: 4, max: 64, message: t('executors.nameRule') },
              ]}
            >
              <Input
                maxLength={64}
                placeholder={t('executors.namePlaceholder')}
                data-testid="executor-form-name"
              />
            </Form.Item>
            <Form.Item
              name="addressType"
              label={t('executors.colAddressType')}
              rules={[{ required: true }]}
            >
              <Radio.Group data-testid="executor-form-address-type">
                <Radio value={0}>{t('executors.typeAuto')}</Radio>
                <Radio value={1}>{t('executors.typeManual')}</Radio>
              </Radio.Group>
            </Form.Item>
            {watchedAddressType === 1 && (
              <Form.Item
                name="addressList"
                label={t('executors.addressListLabel')}
                rules={[
                  { required: true, whitespace: true },
                  {
                    validator(_, value?: string) {
                      const raw = (value ?? '').trim();
                      if (!raw) return Promise.resolve();
                      const items = raw.split(',');
                      const allValid = items.every((item) => {
                        const trimmed = item.trim();
                        return trimmed.length > 0 && isValidHttpUrl(trimmed);
                      });
                      return allValid
                        ? Promise.resolve()
                        : Promise.reject(new Error(t('executors.addressListRule')));
                    },
                  },
                ]}
              >
                <Input.TextArea
                  rows={3}
                  className="xxl-mono"
                  placeholder={t('executors.addressListPlaceholder')}
                  data-testid="executor-form-address-list"
                />
              </Form.Item>
            )}
            <Form.Item
              name="accessToken"
              label={t('executors.colAccessToken')}
              rules={[
                {
                  validator(_, value?: string) {
                    const trimmed = (value ?? '').trim();
                    if (!trimmed) return Promise.resolve();
                    if (
                      trimmed.length >= 4 &&
                      trimmed.length <= 50 &&
                      /^[a-z][a-z0-9_]*$/.test(trimmed)
                    ) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t('executors.tokenRule')));
                  },
                },
              ]}
            >
              <Input
                maxLength={50}
                className="xxl-mono"
                placeholder={t('executors.accessTokenPlaceholder')}
                data-testid="executor-form-token"
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>
    </div>
  );
}
