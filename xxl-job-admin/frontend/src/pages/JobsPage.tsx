import {
  ClockCircleOutlined,
  CloudServerOutlined,
  CodeOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  FileSearchOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import {
  createJob,
  deleteJob,
  fetchBootstrap,
  fetchJobsPage,
  fetchNextTriggerTimes,
  loadExecutorById,
  startJob,
  stopJob,
  triggerJob,
  updateJob,
} from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import type { XxlJobGroup, XxlJobInfo } from '../types/api';
import {
  BLOCK_STRATEGIES,
  GLUE_TYPES,
  MISFIRE_STRATEGIES,
  ROUTE_STRATEGIES,
  SCHEDULE_TYPES,
  getGlueTemplate,
} from '../utils/enums';

interface JobFormValues {
  jobGroup: number;
  name: string;
  author: string;
  alarmEmail?: string;
  scheduleType: string;
  scheduleConf?: string;
  misfireStrategy: string;
  glueType: string;
  executorHandler?: string;
  executorParam?: string;
  executorRouteStrategy: string;
  executorBlockStrategy: string;
  childJobId?: string;
  executorTimeout?: number;
  executorFailRetryCount?: number;
}

function parseJobGroupParam(raw: string | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : -1;
}

function parseTriggerStatusParam(raw: string | null): number {
  return raw === '0' || raw === '1' ? Number(raw) : -1;
}

export function JobsPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { me, isAdmin } = useAuth();
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filter state
  const [jobGroup, setJobGroup] = useState<number>(() =>
    parseJobGroupParam(searchParams.get('jobGroup')),
  );
  const [triggerStatus, setTriggerStatus] = useState<number>(() =>
    parseTriggerStatusParam(searchParams.get('triggerStatus')),
  );
  const [nameInput, setNameInput] = useState('');
  const [handlerInput, setHandlerInput] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [appliedFilter, setAppliedFilter] = useState({
    name: '',
    executorHandler: '',
    author: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Sync URL searchParams into filter state when navigated via Cmd+K or deep links
  const urlJobGroupParam = searchParams.get('jobGroup');
  const urlStatusParam = searchParams.get('triggerStatus');
  useEffect(() => {
    if (urlJobGroupParam !== null) {
      setJobGroup(parseJobGroupParam(urlJobGroupParam));
      setPage(1);
    }
    if (urlStatusParam !== null) {
      setTriggerStatus(parseTriggerStatusParam(urlStatusParam));
      setPage(1);
    }
  }, [urlJobGroupParam, urlStatusParam]);

  // Action states
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'copy' | null>(null);
  const [editingJob, setEditingJob] = useState<XxlJobInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [jobForm] = Form.useForm<JobFormValues>();
  const watchedScheduleType = Form.useWatch('scheduleType', jobForm);
  const watchedGlueType = Form.useWatch('glueType', jobForm);

  // Inline preview next 5 runs inside Job Modal
  const [inlineNextRuns, setInlineNextRuns] = useState<string[] | null>(null);
  const [inlineNextErr, setInlineNextErr] = useState<string | null>(null);
  const [inlineNextLoading, setInlineNextLoading] = useState(false);

  // Run Once modal
  const [triggerModalJob, setTriggerModalJob] = useState<XxlJobInfo | null>(null);
  const [triggerParam, setTriggerParam] = useState('');
  const [triggerAddress, setTriggerAddress] = useState('');
  const [triggerSubmitting, setTriggerSubmitting] = useState(false);

  // Next Trigger Times modal (row action)
  const [nextRunsModal, setNextRunsModal] = useState<{
    job: XxlJobInfo;
    times: string[];
    loading: boolean;
    error?: string;
  } | null>(null);

  // Online Nodes modal
  const [nodesModal, setNodesModal] = useState<{
    group?: XxlJobGroup;
    loading: boolean;
    error?: string;
  } | null>(null);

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

  // Non-admin users must filter by a permitted jobGroup (> 0); clamp unauthorized/missing group IDs
  useEffect(() => {
    if (!isAdmin && jobGroups.length > 0) {
      const valid = jobGroups.some((g) => g.id === jobGroup);
      if (!valid) {
        setJobGroup(jobGroups[0].id);
      }
    }
  }, [isAdmin, jobGroup, jobGroups]);

  const effectiveJobGroup = useMemo(() => {
    if (isAdmin) return jobGroup;
    if (jobGroups.length === 0) return -1;
    return jobGroups.some((g) => g.id === jobGroup) ? jobGroup : jobGroups[0].id;
  }, [isAdmin, jobGroup, jobGroups]);

  const canQueryJobs =
    permissionsReady && !noExecutorPermission && (isAdmin || effectiveJobGroup > 0);

  const {
    data: jobsPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'jobs',
      page,
      pageSize,
      effectiveJobGroup,
      triggerStatus,
      appliedFilter.name,
      appliedFilter.executorHandler,
      appliedFilter.author,
    ],
    enabled: canQueryJobs,
    queryFn: () =>
      fetchJobsPage({
        offset: (page - 1) * pageSize,
        pagesize: pageSize,
        jobGroup: effectiveJobGroup,
        triggerStatus,
        name: appliedFilter.name,
        executorHandler: appliedFilter.executorHandler,
        author: appliedFilter.author,
      }),
  });

  const syncUrlParams = useCallback(
    (nextGroup: number, nextStatus: number) => {
      const next = new URLSearchParams();
      if (nextGroup > 0) next.set('jobGroup', String(nextGroup));
      if (nextStatus === 0 || nextStatus === 1) next.set('triggerStatus', String(nextStatus));
      setSearchParams(next, { replace: true });
    },
    [setSearchParams],
  );

  const openCreateModal = useCallback(() => {
    setEditingJob(null);
    setModalMode('create');
    setInlineNextRuns(null);
    setInlineNextErr(null);
    jobForm.setFieldsValue({
      jobGroup: effectiveJobGroup > 0 ? effectiveJobGroup : jobGroups[0]?.id,
      name: '',
      author: me?.username || '',
      alarmEmail: '',
      scheduleType: 'CRON',
      scheduleConf: '0 0 0 * * ? *',
      misfireStrategy: 'DO_NOTHING',
      glueType: 'BEAN',
      executorHandler: '',
      executorParam: '',
      executorRouteStrategy: 'FIRST',
      executorBlockStrategy: 'SERIAL_EXECUTION',
      childJobId: '',
      executorTimeout: 0,
      executorFailRetryCount: 0,
    });
  }, [effectiveJobGroup, jobForm, jobGroups, me?.username]);

  // Handle `?action=create` from Command Palette
  useEffect(() => {
    if (searchParams.get('action') === 'create' && jobGroups.length > 0 && modalMode === null) {
      openCreateModal();
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, jobGroups.length, modalMode, openCreateModal]);

  const openEditOrCopyModal = (job: XxlJobInfo, mode: 'edit' | 'copy') => {
    setEditingJob(job);
    setModalMode(mode);
    setInlineNextRuns(null);
    setInlineNextErr(null);

    let nextName = job.name;
    if (mode === 'copy') {
      const suffix = t('jobs.copySuffix');
      const maxBase = Math.max(0, 50 - suffix.length);
      nextName = `${job.name.slice(0, maxBase)}${suffix}`;
    }

    jobForm.setFieldsValue({
      jobGroup: job.jobGroup,
      name: nextName,
      author: job.author,
      alarmEmail: job.alarmEmail ?? '',
      scheduleType: job.scheduleType,
      scheduleConf: job.scheduleConf ?? '',
      misfireStrategy: job.misfireStrategy,
      glueType: job.glueType,
      executorHandler: job.executorHandler ?? '',
      executorParam: job.executorParam ?? '',
      executorRouteStrategy: job.executorRouteStrategy,
      executorBlockStrategy: job.executorBlockStrategy,
      childJobId: job.childJobId ?? '',
      executorTimeout: job.executorTimeout ?? 0,
      executorFailRetryCount: job.executorFailRetryCount ?? 0,
    });
  };

  const handleSaveJob = async () => {
    let values: JobFormValues;
    try {
      values = await jobForm.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...values,
        name: values.name.trim(),
        author: values.author.trim(),
        scheduleConf: values.scheduleType === 'NONE' ? '' : (values.scheduleConf ?? '').trim(),
        executorHandler: values.glueType === 'BEAN' ? (values.executorHandler ?? '').trim() : '',
        executorParam: values.executorParam ?? '',
        alarmEmail: (values.alarmEmail ?? '').trim(),
        childJobId: (values.childJobId ?? '').trim(),
        executorTimeout: values.executorTimeout ?? 0,
        executorFailRetryCount: values.executorFailRetryCount ?? 0,
      };

      if (modalMode === 'edit' && editingJob) {
        await updateJob({ ...payload, id: editingJob.id });
      } else {
        const canReuseSource =
          modalMode === 'copy' &&
          editingJob &&
          editingJob.glueType === values.glueType &&
          Boolean(editingJob.glueSource);
        const glueSource = canReuseSource
          ? (editingJob.glueSource ?? '')
          : getGlueTemplate(values.glueType);
        await createJob({
          ...payload,
          glueSource,
          glueRemark: t('jobs.glueInitRemark'),
        });
      }

      message.success(t('common.operationSuccess'));
      setModalMode(null);
      setEditingJob(null);
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewInlineNext5 = async () => {
    const st = jobForm.getFieldValue('scheduleType') as string;
    const sc = (jobForm.getFieldValue('scheduleConf') as string) ?? '';
    setInlineNextLoading(true);
    setInlineNextErr(null);
    try {
      const list = await fetchNextTriggerTimes(st, sc.trim());
      setInlineNextRuns(list ?? []);
    } catch (err) {
      setInlineNextRuns(null);
      setInlineNextErr(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setInlineNextLoading(false);
    }
  };

  const handleToggleStatus = async (job: XxlJobInfo, nextRunning: boolean) => {
    setTogglingId(job.id);
    try {
      if (nextRunning) {
        await startJob(job.id);
        message.success(t('jobs.startSuccess'));
      } else {
        await stopJob(job.id);
        message.success(t('jobs.stopSuccess'));
      }
      void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteJob = async (job: XxlJobInfo) => {
    try {
      await deleteJob(job.id);
      message.success(t('common.operationSuccess'));
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    }
  };

  const handleOpenTrigger = (job: XxlJobInfo) => {
    setTriggerModalJob(job);
    setTriggerParam(job.executorParam ?? '');
    setTriggerAddress('');
  };

  const handleTriggerSubmit = async () => {
    if (!triggerModalJob) return;
    setTriggerSubmitting(true);
    try {
      await triggerJob(triggerModalJob.id, triggerParam, triggerAddress.trim());
      message.success(t('jobs.triggerSuccess'));
      setTriggerModalJob(null);
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setTriggerSubmitting(false);
    }
  };

  const handleShowNextTriggers = async (job: XxlJobInfo) => {
    setNextRunsModal({ job, times: [], loading: true });
    try {
      const times = await fetchNextTriggerTimes(job.scheduleType, job.scheduleConf ?? '');
      setNextRunsModal({ job, times: times ?? [], loading: false });
    } catch (err) {
      setNextRunsModal({
        job,
        times: [],
        loading: false,
        error: err instanceof Error ? err.message : t('common.operationFailed'),
      });
    }
  };

  const handleShowOnlineNodes = async (job: XxlJobInfo) => {
    setNodesModal({ loading: true });
    try {
      const group = await loadExecutorById(job.jobGroup);
      setNodesModal({ group, loading: false });
    } catch (err) {
      setNodesModal({
        loading: false,
        error: err instanceof Error ? err.message : t('common.operationFailed'),
      });
    }
  };

  const handleSearch = () => {
    if (!canQueryJobs) return;
    setPage(1);
    setAppliedFilter({
      name: nameInput.trim(),
      executorHandler: handlerInput.trim(),
      author: authorInput.trim(),
    });
    syncUrlParams(effectiveJobGroup, triggerStatus);
  };

  const handleReset = () => {
    const defaultGroup = isAdmin ? -1 : (jobGroups[0]?.id ?? -1);
    setJobGroup(defaultGroup);
    setTriggerStatus(-1);
    setNameInput('');
    setHandlerInput('');
    setAuthorInput('');
    setAppliedFilter({ name: '', executorHandler: '', author: '' });
    setPage(1);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const scheduleConfLabel =
    watchedScheduleType === 'CRON'
      ? t('jobs.scheduleConfCron')
      : watchedScheduleType === 'FIX_RATE'
        ? t('jobs.scheduleConfFixRate')
        : t('jobs.fieldScheduleConf');

  const columns: ColumnsType<XxlJobInfo> = [
    {
      title: t('jobs.colId'),
      dataIndex: 'id',
      width: 64,
      render: (id: number) => <span className="xxl-mono font-medium">#{id}</span>,
    },
    {
      title: t('jobs.colName'),
      dataIndex: 'name',
      width: 215,
      render: (name: string, record) => {
        const grp = groupMap.get(record.jobGroup);
        return (
          <div className="flex flex-col gap-0.5 min-w-0">
            <Typography.Text strong ellipsis={{ tooltip: name }}>
              {name}
            </Typography.Text>
            {grp ? (
              <Tooltip title={grp.appname} placement="bottomLeft">
                <Typography.Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                  {grp.name}
                </Typography.Text>
              </Tooltip>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                #{record.jobGroup}
              </Typography.Text>
            )}
          </div>
        );
      },
    },
    {
      title: t('jobs.colSchedule'),
      key: 'schedule',
      width: 180,
      render: (_, record) => (
        <Space size={6} wrap>
          <Tag color={record.scheduleType === 'NONE' ? 'default' : 'blue'}>
            {t(`enums.scheduleType.${record.scheduleType}`, { defaultValue: record.scheduleType })}
          </Tag>
          {record.scheduleConf && (
            <Typography.Text
              code
              copyable={{ text: record.scheduleConf }}
              className="xxl-mono text-xs"
            >
              {record.scheduleConf}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: t('jobs.colExecution'),
      key: 'execution',
      width: 195,
      render: (_, record) => (
        <div className="flex flex-col gap-1">
          <Space size={6}>
            <Tag color={record.glueType === 'BEAN' ? 'cyan' : 'geekblue'}>
              {t(`enums.glue.${record.glueType}`, { defaultValue: record.glueType })}
            </Tag>
          </Space>
          {record.executorHandler && (
            <Typography.Text
              type="secondary"
              copyable={{ text: record.executorHandler }}
              className="xxl-mono text-xs"
              ellipsis={{ tooltip: record.executorHandler }}
            >
              {record.executorHandler}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: t('jobs.colAuthor'),
      dataIndex: 'author',
      width: 88,
      ellipsis: true,
    },
    {
      title: t('jobs.colStatus'),
      dataIndex: 'triggerStatus',
      width: 98,
      render: (status: number, record) => {
        const disabledNone = status === 0 && record.scheduleType === 'NONE';
        const sw = (
          <Switch
            checked={status === 1}
            disabled={disabledNone}
            loading={togglingId === record.id}
            checkedChildren={t('jobs.statusRunning')}
            unCheckedChildren={t('jobs.statusStopped')}
            onChange={(checked) => void handleToggleStatus(record, checked)}
            data-testid={`job-status-switch-${record.id}`}
          />
        );
        return disabledNone ? <Tooltip title={t('jobs.noneCannotStart')}>{sw}</Tooltip> : sw;
      },
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 236,
      fixed: 'right',
      render: (_, record) => {
        const isNoneSchedule = record.scheduleType === 'NONE';
        return (
          <Space size={2} wrap>
            <Tooltip title={t('jobs.runOnce')}>
              <Button
                type="text"
                size="small"
                icon={<PlayCircleOutlined style={{ color: token.colorSuccess }} />}
                onClick={() => handleOpenTrigger(record)}
                data-testid={`job-run-btn-${record.id}`}
              />
            </Tooltip>
            <Tooltip title={t('jobs.viewLogs')}>
              <Button
                type="text"
                size="small"
                icon={<FileSearchOutlined />}
                onClick={() => navigate(`/logs?jobGroup=${record.jobGroup}&jobId=${record.id}`)}
                data-testid={`job-logs-btn-${record.id}`}
              />
            </Tooltip>
            {record.glueType !== 'BEAN' && (
              <Tooltip title={t('jobs.glueIde')}>
                <Button
                  type="text"
                  size="small"
                  icon={<CodeOutlined style={{ color: token.colorPrimary }} />}
                  onClick={() => navigate(`/jobs/${record.id}/code`)}
                  data-testid={`job-glue-btn-${record.id}`}
                />
              </Tooltip>
            )}
            <Tooltip title={isNoneSchedule ? t('jobs.noneNoNextTime') : t('jobs.nextTriggers')}>
              <Button
                type="text"
                size="small"
                disabled={isNoneSchedule}
                icon={<ClockCircleOutlined />}
                onClick={() => void handleShowNextTriggers(record)}
                data-testid={`job-next-btn-${record.id}`}
              />
            </Tooltip>
            <Tooltip title={t('jobs.onlineNodes')}>
              <Button
                type="text"
                size="small"
                icon={<CloudServerOutlined />}
                onClick={() => void handleShowOnlineNodes(record)}
                data-testid={`job-nodes-btn-${record.id}`}
              />
            </Tooltip>
            <Tooltip title={t('common.edit')}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => openEditOrCopyModal(record, 'edit')}
                data-testid={`job-edit-btn-${record.id}`}
              />
            </Tooltip>
            <Tooltip title={t('common.copy')}>
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={() => openEditOrCopyModal(record, 'copy')}
                data-testid={`job-copy-btn-${record.id}`}
              />
            </Tooltip>
            <Popconfirm
              title={t('common.confirmDeleteTitle')}
              description={t('jobs.deleteConfirm', { name: record.name, id: record.id })}
              onConfirm={() => void handleDeleteJob(record)}
              okButtonProps={{ danger: true }}
            >
              <Tooltip title={t('common.delete')}>
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  data-testid={`job-delete-btn-${record.id}`}
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="jobs-page">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('jobs.title')}
        </Typography.Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              if (canQueryJobs) void refetch();
            }}
            disabled={!canQueryJobs}
            data-testid="jobs-refresh-btn"
          >
            {t('common.refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateModal}
            disabled={!permissionsReady || noExecutorPermission || jobGroups.length === 0}
            data-testid="jobs-create-btn"
          >
            {t('jobs.createJob')}
          </Button>
        </Space>
      </div>

      {noExecutorPermission && (
        <Alert
          type="warning"
          showIcon
          message={t('jobs.noExecutorPermission')}
          data-testid="jobs-no-permission-alert"
        />
      )}

      {/* Filter Bar */}
      <Card styles={{ body: { padding: '16px 20px' } }}>
        <Space wrap size="middle" className="w-full">
          <Select
            style={{ width: 210 }}
            value={!isAdmin && effectiveJobGroup <= 0 ? undefined : effectiveJobGroup}
            placeholder={t('jobs.fieldJobGroup')}
            disabled={noExecutorPermission}
            onChange={(val) => {
              setJobGroup(val);
              setPage(1);
              syncUrlParams(val, triggerStatus);
            }}
            data-testid="jobs-filter-group"
            options={[
              ...(isAdmin ? [{ value: -1, label: t('jobs.allExecutors') }] : []),
              ...jobGroups.map((g) => ({ value: g.id, label: `${g.name} (${g.appname})` })),
            ]}
          />
          <Select
            style={{ width: 130 }}
            value={triggerStatus}
            disabled={noExecutorPermission}
            onChange={(val) => {
              setTriggerStatus(val);
              setPage(1);
              syncUrlParams(effectiveJobGroup, val);
            }}
            data-testid="jobs-filter-status"
            options={[
              { value: -1, label: t('jobs.statusAll') },
              { value: 1, label: t('jobs.statusRunning') },
              { value: 0, label: t('jobs.statusStopped') },
            ]}
          />
          <Input
            style={{ width: 175 }}
            placeholder={t('jobs.searchName')}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="jobs-filter-name"
          />
          <Input
            style={{ width: 165 }}
            placeholder={t('jobs.searchHandler')}
            value={handlerInput}
            onChange={(e) => setHandlerInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="jobs-filter-handler"
          />
          <Input
            style={{ width: 130 }}
            placeholder={t('jobs.searchAuthor')}
            value={authorInput}
            onChange={(e) => setAuthorInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            data-testid="jobs-filter-author"
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            onClick={handleSearch}
            disabled={!canQueryJobs}
            data-testid="jobs-search-btn"
          >
            {t('common.search')}
          </Button>
          <Button onClick={handleReset} disabled={!canQueryJobs} data-testid="jobs-reset-btn">
            {t('common.reset')}
          </Button>
        </Space>
      </Card>

      {/* Jobs Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<XxlJobInfo>
          rowKey="id"
          columns={columns}
          dataSource={canQueryJobs ? (jobsPage?.data ?? []) : []}
          loading={isLoading || (!isAdmin && bootLoading)}
          scroll={{ x: 1076 }}
          data-testid="jobs-table"
          pagination={{
            current: page,
            pageSize,
            total: canQueryJobs ? (jobsPage?.total ?? 0) : 0,
            showSizeChanger: true,
            showTotal: (total) => t('common.totalItems', { total }),
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
          }}
        />
      </Card>

      {/* Create / Edit / Copy Job Modal */}
      <Modal
        open={modalMode !== null}
        onCancel={() => setModalMode(null)}
        onOk={() => void handleSaveJob()}
        confirmLoading={saving}
        width={760}
        destroyOnClose
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        title={
          modalMode === 'edit'
            ? t('jobs.editJob')
            : modalMode === 'copy'
              ? t('jobs.copyJob')
              : t('jobs.createJob')
        }
      >
        <div data-testid="job-form-modal">
          <Form<JobFormValues>
            form={jobForm}
            layout="vertical"
            className="mt-3"
            onFinish={() => void handleSaveJob()}
          >
            <button type="submit" hidden />
            <Typography.Text strong type="secondary" className="block mb-2 text-xs uppercase">
              {t('jobs.sectionBasic')}
            </Typography.Text>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="jobGroup"
                  label={t('jobs.fieldJobGroup')}
                  rules={[{ required: true }]}
                >
                  <Select
                    data-testid="job-form-group"
                    options={jobGroups.map((g) => ({
                      value: g.id,
                      label: `${g.name} (${g.appname})`,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="name"
                  label={t('jobs.fieldName')}
                  rules={[{ required: true, whitespace: true }]}
                >
                  <Input
                    maxLength={50}
                    placeholder={t('jobs.fieldNamePlaceholder')}
                    data-testid="job-form-name"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="author"
                  label={t('jobs.fieldAuthor')}
                  rules={[{ required: true, whitespace: true }]}
                >
                  <Input
                    maxLength={50}
                    placeholder={t('jobs.fieldAuthorPlaceholder')}
                    data-testid="job-form-author"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="alarmEmail" label={t('jobs.fieldAlarmEmail')}>
                  <Input
                    maxLength={100}
                    placeholder={t('jobs.fieldAlarmEmailPlaceholder')}
                    data-testid="job-form-email"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider style={{ margin: '8px 0 14px' }} />
            <Typography.Text strong type="secondary" className="block mb-2 text-xs uppercase">
              {t('jobs.sectionSchedule')}
            </Typography.Text>
            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item
                  name="scheduleType"
                  label={t('jobs.fieldScheduleType')}
                  rules={[{ required: true }]}
                >
                  <Select
                    data-testid="job-form-schedule-type"
                    onChange={() => {
                      jobForm.setFieldValue('scheduleConf', '');
                      setInlineNextRuns(null);
                      setInlineNextErr(null);
                    }}
                    options={SCHEDULE_TYPES.map((s) => ({
                      value: s,
                      label: t(`enums.scheduleType.${s}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={16}>
                <Form.Item
                  label={scheduleConfLabel}
                  required={watchedScheduleType !== 'NONE'}
                  style={{ marginBottom: inlineNextRuns || inlineNextErr ? 8 : 24 }}
                >
                  <Space.Compact className="w-full">
                    <Form.Item
                      name="scheduleConf"
                      noStyle
                      rules={
                        watchedScheduleType === 'FIX_RATE'
                          ? [
                              { required: true },
                              { pattern: /^[1-9]\d*$/, message: t('jobs.fixRateRule') },
                            ]
                          : watchedScheduleType !== 'NONE'
                            ? [{ required: true, whitespace: true }]
                            : undefined
                      }
                    >
                      <Input
                        disabled={watchedScheduleType === 'NONE'}
                        maxLength={watchedScheduleType === 'FIX_RATE' ? 10 : 128}
                        className="xxl-mono"
                        placeholder={
                          watchedScheduleType === 'FIX_RATE'
                            ? t('jobs.fieldFixRatePlaceholder')
                            : t('jobs.fieldCronPlaceholder')
                        }
                        data-testid="job-form-schedule-conf"
                      />
                    </Form.Item>
                    <Button
                      icon={<ClockCircleOutlined />}
                      disabled={watchedScheduleType === 'NONE'}
                      loading={inlineNextLoading}
                      onClick={() => void handlePreviewInlineNext5()}
                      data-testid="job-form-preview-next-btn"
                    >
                      {t('jobs.previewNext5')}
                    </Button>
                  </Space.Compact>
                </Form.Item>

                {inlineNextErr && (
                  <Alert type="error" showIcon message={inlineNextErr} className="mb-3" />
                )}
                {inlineNextRuns && (
                  <div
                    className="mb-3 px-3 py-2 rounded-md text-xs"
                    style={{
                      background: token.colorFillQuaternary,
                      border: `1px solid ${token.colorBorderSecondary}`,
                    }}
                    data-testid="job-form-next-runs-preview"
                  >
                    {inlineNextRuns.length === 0 ? (
                      <Typography.Text type="secondary">{t('jobs.noNextRuns')}</Typography.Text>
                    ) : (
                      <Space wrap size={6}>
                        {inlineNextRuns.map((timeStr) => (
                          <Tag key={timeStr} className="xxl-mono" style={{ marginInlineEnd: 0 }}>
                            {timeStr}
                          </Tag>
                        ))}
                      </Space>
                    )}
                  </div>
                )}
              </Col>
            </Row>

            <Divider style={{ margin: '8px 0 14px' }} />
            <Typography.Text strong type="secondary" className="block mb-2 text-xs uppercase">
              {t('jobs.sectionExecution')}
            </Typography.Text>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="glueType"
                  label={t('jobs.fieldGlueType')}
                  rules={[{ required: true }]}
                >
                  <Select
                    disabled={modalMode === 'edit'}
                    data-testid="job-form-glue-type"
                    onChange={(nextGlue: string) => {
                      if (nextGlue !== 'BEAN') {
                        jobForm.setFieldValue('executorHandler', '');
                      }
                    }}
                    options={GLUE_TYPES.map((g) => ({
                      value: g,
                      label: t(`enums.glue.${g}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="executorHandler"
                  label={t('jobs.fieldHandler')}
                  rules={
                    watchedGlueType === 'BEAN' ? [{ required: true, whitespace: true }] : undefined
                  }
                >
                  <Input
                    disabled={watchedGlueType !== 'BEAN'}
                    maxLength={100}
                    className="xxl-mono"
                    placeholder={t('jobs.fieldHandlerPlaceholder')}
                    data-testid="job-form-handler"
                  />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item name="executorParam" label={t('jobs.fieldParam')}>
                  <Input.TextArea
                    rows={2}
                    maxLength={2048}
                    placeholder={t('jobs.fieldParamPlaceholder')}
                    data-testid="job-form-param"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider style={{ margin: '8px 0 14px' }} />
            <Typography.Text strong type="secondary" className="block mb-2 text-xs uppercase">
              {t('jobs.sectionAdvanced')}
            </Typography.Text>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="executorRouteStrategy"
                  label={t('jobs.fieldRoute')}
                  rules={[{ required: true }]}
                >
                  <Select
                    data-testid="job-form-route"
                    options={ROUTE_STRATEGIES.map((r) => ({
                      value: r,
                      label: t(`enums.route.${r}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="childJobId" label={t('jobs.fieldChildJobId')}>
                  <Input
                    maxLength={100}
                    placeholder={t('jobs.fieldChildJobIdPlaceholder')}
                    data-testid="job-form-child-job"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="misfireStrategy"
                  label={t('jobs.fieldMisfire')}
                  rules={[{ required: true }]}
                >
                  <Select
                    data-testid="job-form-misfire"
                    options={MISFIRE_STRATEGIES.map((m) => ({
                      value: m,
                      label: t(`enums.misfire.${m}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="executorBlockStrategy"
                  label={t('jobs.fieldBlock')}
                  rules={[{ required: true }]}
                >
                  <Select
                    data-testid="job-form-block"
                    options={BLOCK_STRATEGIES.map((b) => ({
                      value: b,
                      label: t(`enums.block.${b}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="executorTimeout" label={t('jobs.fieldTimeout')}>
                  <InputNumber
                    min={0}
                    max={999999}
                    precision={0}
                    className="w-full"
                    data-testid="job-form-timeout"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="executorFailRetryCount" label={t('jobs.fieldRetry')}>
                  <InputNumber
                    min={0}
                    max={9999}
                    precision={0}
                    className="w-full"
                    data-testid="job-form-retry"
                  />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </div>
      </Modal>

      {/* Run Once Modal */}
      <Modal
        open={triggerModalJob !== null}
        onCancel={() => setTriggerModalJob(null)}
        onOk={() => void handleTriggerSubmit()}
        confirmLoading={triggerSubmitting}
        title={
          triggerModalJob
            ? `${t('jobs.triggerTitle')} · #${triggerModalJob.id} ${triggerModalJob.name}`
            : ''
        }
        okText={t('jobs.runOnce')}
        cancelText={t('common.cancel')}
      >
        <div className="flex flex-col gap-4 mt-4" data-testid="job-trigger-modal">
          <div>
            <Typography.Text strong className="block mb-1.5 text-sm">
              {t('jobs.triggerParam')}
            </Typography.Text>
            <Input.TextArea
              rows={3}
              maxLength={2048}
              value={triggerParam}
              onChange={(e) => setTriggerParam(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleTriggerSubmit();
                }
              }}
              placeholder={t('jobs.triggerParamPlaceholder')}
              data-testid="job-trigger-param-input"
            />
          </div>
          <div>
            <Typography.Text strong className="block mb-1.5 text-sm">
              {t('jobs.triggerAddress')}
            </Typography.Text>
            <Input.TextArea
              rows={2}
              value={triggerAddress}
              onChange={(e) => setTriggerAddress(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleTriggerSubmit();
                }
              }}
              placeholder={t('jobs.triggerAddressPlaceholder')}
              data-testid="job-trigger-address-input"
            />
          </div>
        </div>
      </Modal>

      {/* Next Trigger Times Modal */}
      <Modal
        open={nextRunsModal !== null}
        onCancel={() => setNextRunsModal(null)}
        footer={null}
        width={420}
        title={
          nextRunsModal
            ? `${t('jobs.nextRunsTitle')} · #${nextRunsModal.job.id}`
            : t('jobs.nextRunsTitle')
        }
      >
        <div data-testid="job-next-runs-modal">
          {nextRunsModal?.loading ? (
            <div className="py-6 text-center">{t('common.loading')}</div>
          ) : nextRunsModal?.error ? (
            <Alert type="error" showIcon message={nextRunsModal.error} />
          ) : nextRunsModal && nextRunsModal.times.length > 0 ? (
            <div className="flex flex-col gap-2 py-2">
              {nextRunsModal.times.map((tm, idx) => (
                <div
                  key={tm}
                  className="flex items-center justify-between px-3 py-2 rounded-md"
                  style={{ background: token.colorFillQuaternary }}
                >
                  <Typography.Text type="secondary" className="text-xs">
                    #{idx + 1}
                  </Typography.Text>
                  <Typography.Text copyable={{ text: tm }} className="xxl-mono font-medium">
                    {tm}
                  </Typography.Text>
                </div>
              ))}
            </div>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('jobs.noNextRuns')} />
          )}
        </div>
      </Modal>

      {/* Online Nodes Modal */}
      <Modal
        open={nodesModal !== null}
        onCancel={() => setNodesModal(null)}
        footer={null}
        width={480}
        title={
          nodesModal?.group
            ? `${t('jobs.onlineNodesTitle')} · ${nodesModal.group.name}`
            : t('jobs.onlineNodesTitle')
        }
      >
        <div data-testid="job-nodes-modal">
          {nodesModal?.loading ? (
            <div className="py-6 text-center">{t('common.loading')}</div>
          ) : nodesModal?.error ? (
            <Alert type="error" showIcon message={nodesModal.error} />
          ) : nodesModal?.group?.registryList && nodesModal.group.registryList.length > 0 ? (
            <div className="flex flex-col gap-2 py-2">
              {nodesModal.group.registryList.map((addr) => (
                <div
                  key={addr}
                  className="flex items-center justify-between px-3 py-2 rounded-md"
                  style={{ background: token.colorFillQuaternary }}
                >
                  <Tag color="success">{t('jobs.nodeOnline')}</Tag>
                  <Typography.Text copyable={{ text: addr }} className="xxl-mono">
                    {addr}
                  </Typography.Text>
                </div>
              ))}
            </div>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('jobs.noOnlineNodes')} />
          )}
        </div>
      </Modal>
    </div>
  );
}
