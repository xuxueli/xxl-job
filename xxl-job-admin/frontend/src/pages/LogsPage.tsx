import {
  ClearOutlined,
  CodeOutlined,
  CopyOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Form,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { clearLogs, fetchBootstrap, fetchJobsByGroup, fetchLogsPage, killLog } from '../api/client';
import { LogTerminalDrawer } from '../components/LogTerminalDrawer';
import { useAuth } from '../contexts/AuthContext';
import type { XxlJobGroup, XxlJobInfo, XxlJobLogDTO } from '../types/api';
import { copyText } from '../utils/clipboard';
import { parseSafeFormattedLines } from '../utils/safeText';

const { RangePicker } = DatePicker;

const CLEAR_TYPES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function parseGroupParam(raw: string | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseJobIdParam(raw: string | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseLogStatusParam(raw: string | null): number {
  const n = Number(raw);
  return n === 1 || n === 2 || n === 3 ? n : -1;
}

interface LogDetailModalState {
  log: XxlJobLogDTO;
  mode: 'trigger' | 'handle';
}

export function LogsPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { me, isAdmin } = useAuth();
  const { token } = theme.useToken();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobGroup, setJobGroup] = useState<number>(() =>
    parseGroupParam(searchParams.get('jobGroup')),
  );
  const [jobId, setJobId] = useState<number>(() => parseJobIdParam(searchParams.get('jobId')));
  const [logStatus, setLogStatus] = useState<number>(() =>
    parseLogStatusParam(searchParams.get('logStatus')),
  );
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Sync URL searchParams into filter state when navigated via Cmd+K or deep links
  const urlJobGroupParam = searchParams.get('jobGroup');
  const urlJobIdParam = searchParams.get('jobId');
  const urlStatusParam = searchParams.get('logStatus');
  useEffect(() => {
    if (urlJobGroupParam !== null) {
      setJobGroup(parseGroupParam(urlJobGroupParam));
      setPage(1);
    } else if (urlJobIdParam !== null) {
      setJobGroup(0);
    }
    if (urlJobIdParam !== null) {
      setJobId(parseJobIdParam(urlJobIdParam));
      setPage(1);
    }
    if (urlStatusParam !== null) {
      setLogStatus(parseLogStatusParam(urlStatusParam));
      setPage(1);
    }
  }, [urlJobGroupParam, urlJobIdParam, urlStatusParam]);

  // Modals & Drawers
  const [detailModal, setDetailModal] = useState<LogDetailModalState | null>(null);
  const [terminalLog, setTerminalLog] = useState<XxlJobLogDTO | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearForm] = Form.useForm<{ jobGroup: number; jobId: number; type: number }>();
  const watchedClearGroup = Form.useWatch('jobGroup', clearForm);

  const { data: bootstrap, isLoading: bootLoading } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: fetchBootstrap,
  });

  const jobGroups = bootstrap?.jobGroups ?? [];
  const groupMap = useMemo(() => {
    const m = new Map<number, XxlJobGroup>();
    for (const g of jobGroups) m.set(g.id, g);
    return m;
  }, [jobGroups]);

  const permissionsReady = isAdmin || !bootLoading;
  const noExecutorPermission = !isAdmin && !bootLoading && jobGroups.length === 0;
  const hasValidNonAdminGroup = jobGroups.some((g) => g.id === jobGroup);

  const needsDeepLinkGroupResolve =
    !isAdmin && !bootLoading && jobGroups.length > 0 && !hasValidNonAdminGroup && jobId > 0;
  const permittedGroupIdsKey = useMemo(() => jobGroups.map((g) => g.id).join(','), [jobGroups]);

  const { data: resolvedDeepLinkGroup, isLoading: resolvingDeepLinkGroup } = useQuery({
    queryKey: ['resolveDeepLinkJobGroup', me?.username ?? '', permittedGroupIdsKey, jobId],
    enabled: needsDeepLinkGroupResolve,
    staleTime: 30_000,
    queryFn: async () => {
      const results = await Promise.allSettled(
        jobGroups.map(async (g) => {
          const jobs = await fetchJobsByGroup(g.id);
          return jobs.some((j) => j.id === jobId) ? g.id : null;
        }),
      );
      for (const res of results) {
        if (res.status === 'fulfilled' && res.value !== null) {
          return res.value;
        }
      }
      return 0;
    },
  });

  // Non-admins must pick a permitted group (> 0); resolve deep-link jobId first before clamping
  useEffect(() => {
    if (isAdmin || bootLoading || jobGroups.length === 0) return;
    if (hasValidNonAdminGroup) return;

    if (jobId > 0) {
      if (resolvingDeepLinkGroup || resolvedDeepLinkGroup === undefined) return;
      if (resolvedDeepLinkGroup > 0) {
        setJobGroup(resolvedDeepLinkGroup);
      } else {
        setJobGroup(jobGroups[0].id);
        setJobId(0);
      }
      return;
    }

    setJobGroup(jobGroups[0].id);
    setJobId(0);
  }, [
    bootLoading,
    hasValidNonAdminGroup,
    isAdmin,
    jobGroups,
    jobId,
    resolvedDeepLinkGroup,
    resolvingDeepLinkGroup,
  ]);

  const effectiveJobGroup = useMemo(() => {
    if (isAdmin) return jobGroup;
    if (jobGroups.length === 0) return 0;
    if (hasValidNonAdminGroup) return jobGroup;
    if (needsDeepLinkGroupResolve) return 0;
    return jobGroups[0].id;
  }, [hasValidNonAdminGroup, isAdmin, jobGroup, jobGroups, needsDeepLinkGroupResolve]);

  const canQueryLogs =
    permissionsReady &&
    !noExecutorPermission &&
    !needsDeepLinkGroupResolve &&
    (isAdmin || effectiveJobGroup > 0);
  const canClearLogs =
    permissionsReady && !noExecutorPermission && (isAdmin || jobGroups.length > 0);

  // Dynamically load jobs for the selected filter group (0 = all permitted groups)
  const { data: groupJobs = [] } = useQuery({
    queryKey: ['jobsByGroup', effectiveJobGroup],
    queryFn: () => fetchJobsByGroup(effectiveJobGroup),
    enabled: canQueryLogs,
  });

  // Dynamically load jobs for the Clear Logs modal's own selected group
  const clearQueryGroup =
    typeof watchedClearGroup === 'number' ? watchedClearGroup : effectiveJobGroup;
  const clearGroupValid =
    isAdmin ||
    (typeof watchedClearGroup === 'number' &&
      watchedClearGroup > 0 &&
      jobGroups.some((g) => g.id === watchedClearGroup));
  const { data: clearModalJobs = [] } = useQuery({
    queryKey: ['jobsByGroup', clearQueryGroup],
    queryFn: () => fetchJobsByGroup(clearQueryGroup),
    enabled:
      clearModalOpen &&
      canClearLogs &&
      (isAdmin || (clearQueryGroup > 0 && jobGroups.some((g) => g.id === clearQueryGroup))),
  });

  const jobNameMap = useMemo(() => {
    const m = new Map<number, XxlJobInfo>();
    for (const j of groupJobs) m.set(j.id, j);
    return m;
  }, [groupJobs]);

  const filterTimeStr = useMemo(() => {
    if (!dateRange) return '';
    return `${dateRange[0].format('YYYY-MM-DD HH:mm:ss')} - ${dateRange[1].format('YYYY-MM-DD HH:mm:ss')}`;
  }, [dateRange]);

  const {
    data: logsPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['logs', page, pageSize, effectiveJobGroup, jobId, logStatus, filterTimeStr],
    enabled: canQueryLogs,
    queryFn: () =>
      fetchLogsPage({
        offset: (page - 1) * pageSize,
        pagesize: pageSize,
        jobGroup: effectiveJobGroup,
        jobId,
        logStatus,
        filterTime: filterTimeStr,
      }),
  });

  const syncUrlParams = useCallback(
    (nextGroup: number, nextJobId: number, nextStatus: number) => {
      const next = new URLSearchParams();
      if (nextGroup > 0) next.set('jobGroup', String(nextGroup));
      if (nextJobId > 0) next.set('jobId', String(nextJobId));
      if (nextStatus === 1 || nextStatus === 2 || nextStatus === 3) {
        next.set('logStatus', String(nextStatus));
      }
      setSearchParams(next, { replace: true });
    },
    [setSearchParams],
  );

  const handleKill = async (log: XxlJobLogDTO) => {
    try {
      await killLog(log.id);
      message.success(t('logs.killSuccess'));
      void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    }
  };

  const openClearModal = () => {
    if (!canClearLogs) return;
    const defaultGroup = isAdmin
      ? effectiveJobGroup
      : jobGroups.some((g) => g.id === effectiveJobGroup)
        ? effectiveJobGroup
        : jobGroups[0]?.id;
    if (!isAdmin && (!defaultGroup || defaultGroup <= 0)) {
      return;
    }
    clearForm.setFieldsValue({
      jobGroup: defaultGroup ?? 0,
      jobId: jobId || 0,
      type: 1,
    });
    setClearModalOpen(true);
  };

  const handleClearSubmit = async () => {
    if (!canClearLogs) {
      message.error(t('jobs.noExecutorPermission'));
      return;
    }
    let values: { jobGroup: number; jobId: number; type: number };
    try {
      values = await clearForm.validateFields();
    } catch {
      return;
    }
    if (!isAdmin && (!values.jobGroup || !jobGroups.some((g) => g.id === values.jobGroup))) {
      message.error(t('jobs.noExecutorPermission'));
      return;
    }
    setClearing(true);
    try {
      await clearLogs(values.jobGroup, values.jobId ?? 0, values.type);
      message.success(t('logs.clearSuccess'));
      setClearModalOpen(false);
      if (canQueryLogs) void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setClearing(false);
    }
  };

  const handleReset = () => {
    const defaultGroup = isAdmin ? 0 : (jobGroups[0]?.id ?? 0);
    setJobGroup(defaultGroup);
    setJobId(0);
    setLogStatus(-1);
    setDateRange(null);
    setPage(1);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const renderTriggerResult = (record: XxlJobLogDTO) => {
    if (record.triggerCode === 200) {
      return <Tag color="success">{t('logs.stateSuccess')}</Tag>;
    }
    if (record.triggerCode === 0) {
      return <Tag>{t('logs.statePending')}</Tag>;
    }
    return <Tag color="error">{t('logs.stateFail')}</Tag>;
  };

  const renderHandleResult = (record: XxlJobLogDTO) => {
    if (record.handleCode === 200) {
      return <Tag color="success">{t('logs.stateSuccess')}</Tag>;
    }
    if (record.handleCode === 502) {
      return <Tag color="error">{t('logs.stateTimeout')}</Tag>;
    }
    if (record.handleCode !== 0) {
      return <Tag color="error">{t('logs.stateFail')}</Tag>;
    }
    if (record.triggerCode === 200 && record.handleCode === 0) {
      return <Tag color="processing">{t('logs.stateRunning')}</Tag>;
    }
    return <Tag>-</Tag>;
  };

  const columns: ColumnsType<XxlJobLogDTO> = [
    {
      title: t('logs.colLogId'),
      dataIndex: 'id',
      width: 84,
      render: (id: number) => <span className="xxl-mono font-medium">#{id}</span>,
    },
    {
      title: t('logs.colJobId'),
      key: 'job',
      width: 230,
      render: (_, record) => {
        const grp = groupMap.get(record.jobGroup);
        const jobInfo = jobNameMap.get(record.jobId);
        return (
          <div className="flex flex-col gap-0.5 min-w-0">
            <Typography.Text strong ellipsis={{ tooltip: jobInfo?.name }}>
              {jobInfo
                ? `#${record.jobId} ${jobInfo.name}`
                : t('logs.jobPrefix', { id: record.jobId })}
            </Typography.Text>
            <Space size={6}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {grp ? grp.name : t('logs.groupPrefix', { id: record.jobGroup })}
              </Typography.Text>
              {record.executorHandler && (
                <Typography.Text type="secondary" className="xxl-mono text-xs" ellipsis>
                  · {record.executorHandler}
                </Typography.Text>
              )}
            </Space>
          </div>
        );
      },
    },
    {
      title: t('logs.colTriggerTime'),
      dataIndex: 'triggerTime',
      width: 170,
      render: (val?: string | null) => <span className="xxl-mono text-xs">{val || '-'}</span>,
    },
    {
      title: t('logs.colTriggerResult'),
      key: 'triggerResult',
      width: 145,
      render: (_, record) => (
        <Space size={4}>
          {renderTriggerResult(record)}
          {record.triggerMsg && (
            <Button
              type="link"
              size="small"
              icon={<InfoCircleOutlined />}
              onClick={() => setDetailModal({ log: record, mode: 'trigger' })}
              data-testid={`log-trigger-info-btn-${record.id}`}
              style={{ paddingInline: 4 }}
            >
              {t('common.view')}
            </Button>
          )}
        </Space>
      ),
    },
    {
      title: t('logs.colHandleTime'),
      dataIndex: 'handleTime',
      width: 170,
      render: (val?: string | null) => <span className="xxl-mono text-xs">{val || '-'}</span>,
    },
    {
      title: t('logs.colHandleResult'),
      key: 'handleResult',
      width: 155,
      render: (_, record) => (
        <Space size={4}>
          {renderHandleResult(record)}
          {record.handleMsg && (
            <Button
              type="link"
              size="small"
              icon={<InfoCircleOutlined />}
              onClick={() => setDetailModal({ log: record, mode: 'handle' })}
              data-testid={`log-handle-info-btn-${record.id}`}
              style={{ paddingInline: 4 }}
            >
              {t('common.view')}
            </Button>
          )}
        </Space>
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 180,
      fixed: 'right',
      render: (_, record) => {
        const canKill = record.triggerCode === 200 && record.handleCode === 0;
        const canConsole = record.triggerCode === 200 || record.handleCode > 0;
        return (
          <Space size="small">
            <Button
              size="small"
              icon={<CodeOutlined />}
              disabled={!canConsole}
              onClick={() => setTerminalLog(record)}
              data-testid={`log-console-btn-${record.id}`}
            >
              {t('logs.liveConsole')}
            </Button>
            {canKill && (
              <Popconfirm
                title={t('logs.killConfirm', { id: record.id })}
                onConfirm={() => void handleKill(record)}
                okButtonProps={{ danger: true }}
              >
                <Button
                  size="small"
                  danger
                  icon={<StopOutlined />}
                  data-testid={`log-kill-btn-${record.id}`}
                >
                  {t('logs.killJob')}
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const activeDetailText =
    detailModal?.mode === 'handle' ? detailModal.log.handleMsg : detailModal?.log.triggerMsg;
  const detailLines = useMemo(() => parseSafeFormattedLines(activeDetailText), [activeDetailText]);

  return (
    <div className="flex flex-col gap-4" data-testid="logs-page">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('logs.title')}
        </Typography.Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              if (canQueryLogs) void refetch();
            }}
            disabled={!canQueryLogs}
            data-testid="logs-refresh-btn"
          >
            {t('common.refresh')}
          </Button>
          <Button
            danger
            icon={<ClearOutlined />}
            onClick={openClearModal}
            disabled={!canClearLogs}
            data-testid="logs-clear-btn"
          >
            {t('logs.clearLogs')}
          </Button>
        </Space>
      </div>

      {noExecutorPermission && (
        <Alert
          type="warning"
          showIcon
          message={t('jobs.noExecutorPermission')}
          data-testid="logs-no-permission-alert"
        />
      )}

      {/* Filter Bar */}
      <Card styles={{ body: { padding: '16px 20px' } }}>
        <Space wrap size={10}>
          <Select
            style={{ width: 185 }}
            value={!isAdmin && effectiveJobGroup <= 0 ? undefined : effectiveJobGroup}
            placeholder={t('logs.executorGroup')}
            disabled={noExecutorPermission}
            onChange={(val) => {
              setJobGroup(val);
              setJobId(0);
              setPage(1);
              syncUrlParams(val, 0, logStatus);
            }}
            data-testid="logs-filter-group"
            options={[
              ...(isAdmin ? [{ value: 0, label: t('jobs.allExecutors') }] : []),
              ...jobGroups.map((g) => ({ value: g.id, label: g.name })),
            ]}
          />
          <Select
            style={{ width: 185 }}
            value={jobId}
            disabled={noExecutorPermission}
            onChange={(val) => {
              setJobId(val);
              setPage(1);
              syncUrlParams(effectiveJobGroup, val, logStatus);
            }}
            showSearch
            optionFilterProp="label"
            data-testid="logs-filter-job"
            options={[
              { value: 0, label: t('logs.allJobs') },
              ...groupJobs.map((j) => ({ value: j.id, label: `#${j.id} ${j.name}` })),
            ]}
          />
          <Select
            style={{ width: 118 }}
            value={logStatus}
            disabled={noExecutorPermission}
            onChange={(val) => {
              setLogStatus(val);
              setPage(1);
              syncUrlParams(effectiveJobGroup, jobId, val);
            }}
            data-testid="logs-filter-status"
            options={[
              { value: -1, label: t('logs.statusAll') },
              { value: 1, label: t('logs.statusSuccess') },
              { value: 2, label: t('logs.statusFail') },
              { value: 3, label: t('logs.statusRunning') },
            ]}
          />
          <RangePicker
            showTime
            style={{ width: 328 }}
            value={dateRange}
            disabled={noExecutorPermission}
            onChange={(vals) => {
              setDateRange(vals?.[0] && vals[1] ? [vals[0], vals[1]] : null);
              setPage(1);
            }}
            data-testid="logs-filter-range"
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            disabled={!canQueryLogs}
            onClick={() => {
              if (!canQueryLogs) return;
              setPage(1);
              syncUrlParams(effectiveJobGroup, jobId, logStatus);
              void refetch();
            }}
            data-testid="logs-search-btn"
          >
            {t('common.search')}
          </Button>
          <Button onClick={handleReset} disabled={!canQueryLogs} data-testid="logs-reset-btn">
            {t('common.reset')}
          </Button>
        </Space>
      </Card>

      {/* Logs Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<XxlJobLogDTO>
          rowKey="id"
          columns={columns}
          dataSource={canQueryLogs ? (logsPage?.data ?? []) : []}
          loading={isLoading || (!isAdmin && (bootLoading || resolvingDeepLinkGroup))}
          scroll={{ x: 1080 }}
          data-testid="logs-table"
          pagination={{
            current: page,
            pageSize,
            total: canQueryLogs ? (logsPage?.total ?? 0) : 0,
            showSizeChanger: true,
            showTotal: (total) => t('common.totalItems', { total }),
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
          }}
        />
      </Card>

      {/* Safe XSS-free Trigger / Handle Detail Modal */}
      <Modal
        open={detailModal !== null}
        onCancel={() => setDetailModal(null)}
        footer={
          detailModal ? (
            <Space>
              <Button
                icon={<CopyOutlined />}
                onClick={async () => {
                  const text = detailLines
                    .map((line) => line.segments.map((seg) => seg.text).join(''))
                    .join('\n');
                  const ok = await copyText(text);
                  if (ok) {
                    message.success(t('common.copied'));
                  } else {
                    message.error(t('common.operationFailed'));
                  }
                }}
                data-testid="log-detail-copy-btn"
              >
                {t('logs.copyDetail')}
              </Button>
              <Button type="primary" onClick={() => setDetailModal(null)}>
                {t('common.close')}
              </Button>
            </Space>
          ) : null
        }
        width={640}
        title={
          detailModal
            ? `${detailModal.mode === 'handle' ? t('logs.handleDetail') : t('logs.triggerDetail')} · #${detailModal.log.id}`
            : t('logs.triggerDetail')
        }
      >
        {detailModal && (
          <div className="flex flex-col gap-4 mt-3" data-testid="log-trigger-info-modal">
            <Descriptions
              size="small"
              bordered
              column={2}
              styles={{ label: { whiteSpace: 'nowrap' } }}
            >
              <Descriptions.Item label={t('logs.colJobId')}>
                <span className="xxl-mono">#{detailModal.log.jobId}</span>
              </Descriptions.Item>
              <Descriptions.Item label={t('logs.executorAddress')}>
                {detailModal.log.executorAddress ? (
                  <Typography.Text
                    copyable={{ text: detailModal.log.executorAddress }}
                    className="xxl-mono"
                  >
                    {detailModal.log.executorAddress}
                  </Typography.Text>
                ) : (
                  <span className="xxl-mono">-</span>
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('logs.handler')}>
                {detailModal.log.executorHandler ? (
                  <Typography.Text
                    copyable={{ text: detailModal.log.executorHandler }}
                    className="xxl-mono"
                  >
                    {detailModal.log.executorHandler}
                  </Typography.Text>
                ) : (
                  <span className="xxl-mono">-</span>
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('logs.params')}>
                {detailModal.log.executorParam ? (
                  <Typography.Text
                    copyable={{ text: detailModal.log.executorParam }}
                    className="xxl-mono"
                  >
                    {detailModal.log.executorParam}
                  </Typography.Text>
                ) : (
                  <span className="xxl-mono">-</span>
                )}
              </Descriptions.Item>
            </Descriptions>

            <div
              className="p-3.5 rounded-lg text-xs leading-6 xxl-mono"
              style={{
                background: token.colorFillQuaternary,
                border: `1px solid ${token.colorBorderSecondary}`,
                maxHeight: 340,
                overflowY: 'auto',
              }}
              data-testid="log-trigger-msg-body"
            >
              {detailLines.map((line, idx) => (
                <div key={idx} className="break-words">
                  {line.segments.map((seg, sIdx) =>
                    seg.bold ? (
                      <strong key={sIdx}>{seg.text}</strong>
                    ) : (
                      <span key={sIdx}>{seg.text}</span>
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Clear Logs Modal */}
      <Modal
        open={clearModalOpen}
        onCancel={() => setClearModalOpen(false)}
        onOk={() => void handleClearSubmit()}
        confirmLoading={clearing}
        okButtonProps={{ danger: true, disabled: !canClearLogs || !clearGroupValid }}
        okText={t('logs.clearLogs')}
        cancelText={t('common.cancel')}
        title={t('logs.clearModalTitle')}
      >
        <div data-testid="logs-clear-modal">
          <Form form={clearForm} layout="vertical" className="mt-4">
            <Form.Item name="jobGroup" label={t('logs.executorGroup')} rules={[{ required: true }]}>
              <Select
                data-testid="clear-logs-group"
                onChange={() => clearForm.setFieldValue('jobId', 0)}
                options={[
                  ...(isAdmin ? [{ value: 0, label: t('jobs.allExecutors') }] : []),
                  ...jobGroups.map((g) => ({ value: g.id, label: `${g.name} (${g.appname})` })),
                ]}
              />
            </Form.Item>
            <Form.Item name="jobId" label={t('logs.job')}>
              <Select
                data-testid="clear-logs-job"
                showSearch
                optionFilterProp="label"
                options={[
                  { value: 0, label: t('logs.allJobs') },
                  ...clearModalJobs.map((j) => ({ value: j.id, label: `#${j.id} ${j.name}` })),
                ]}
              />
            </Form.Item>
            <Form.Item name="type" label={t('logs.clearPolicy')} rules={[{ required: true }]}>
              <Select
                data-testid="clear-logs-type"
                options={CLEAR_TYPES.map((ct) => ({
                  value: ct,
                  label: t(`logs.clearType${ct}`),
                }))}
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>

      {/* Live Execution Terminal Drawer */}
      <LogTerminalDrawer
        log={terminalLog}
        open={terminalLog !== null}
        onClose={() => setTerminalLog(null)}
        onKilled={() => void refetch()}
      />
    </div>
  );
}
