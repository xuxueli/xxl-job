import {
  CopyOutlined,
  DiffOutlined,
  HistoryOutlined,
  RollbackOutlined,
  SaveOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Breadcrumb,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Row,
  Skeleton,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { fetchJobCode, saveJobCode } from '../api/client';
import { MonacoCodeEditor } from '../components/MonacoCodeEditor';
import { MonacoDiffViewer } from '../components/MonacoDiffViewer';
import { useAuth } from '../contexts/AuthContext';
import type { XxlJobLogGlue } from '../types/api';
import { copyText } from '../utils/clipboard';
import { getGlueTemplate, getMonacoLanguageForGlue } from '../utils/enums';

export function JobCodePage() {
  const { id } = useParams<{ id: string }>();
  const jobId = Number(id);
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const { me, authenticated } = useAuth();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const sessionUser = me?.username ?? '';

  const [code, setCode] = useState('');
  const [savedCode, setSavedCode] = useState('');
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveForm] = Form.useForm<{ glueRemark: string }>();
  const [diffRevision, setDiffRevision] = useState<XxlJobLogGlue | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['jobCode', sessionUser, jobId],
    queryFn: () => fetchJobCode(jobId),
    enabled: authenticated && Number.isFinite(jobId) && jobId > 0,
  });

  useEffect(() => {
    if (authenticated && data?.jobInfo && data.jobInfo.id === jobId) {
      const initial = data.jobInfo.glueSource || getGlueTemplate(data.jobInfo.glueType);
      setCode(initial);
      setSavedCode(initial);
      setDiffRevision(null);
      return;
    }
    setCode('');
    setSavedCode('');
    setDiffRevision(null);
  }, [authenticated, data?.jobInfo, jobId]);

  const jobInfo = data?.jobInfo;
  const revisions = data?.jobLogGlues ?? [];
  const language = getMonacoLanguageForGlue(jobInfo?.glueType);
  const hasUnsaved = code !== savedCode;

  // Block SPA navigation (sidebar, command palette, breadcrumb, browser back/forward) when unsaved edits exist
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsaved &&
      authenticated &&
      nextLocation.pathname !== '/login' &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  // Warn browser tab close/reload if unsaved changes exist
  useEffect(() => {
    if (!hasUnsaved) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsaved]);

  const confirmIfUnsaved = (action: () => void) => {
    if (!hasUnsaved) {
      action();
      return;
    }
    modal.confirm({
      title: t('jobCode.unsavedLeaveTitle'),
      content: t('jobCode.unsavedLeaveDesc'),
      okText: t('jobCode.discard'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: action,
    });
  };

  const handleRevert = () => {
    setCode(savedCode);
  };

  const openSaveModal = () => {
    saveForm.resetFields();
    setSaveModalOpen(true);
  };

  const handleSaveSubmit = async () => {
    let values: { glueRemark: string };
    try {
      values = await saveForm.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await saveJobCode(jobId, code, values.glueRemark.trim());
      message.success(t('jobCode.saveSuccess'));
      setSavedCode(code);
      setSaveModalOpen(false);
      void refetch();
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleLoadRevision = (rev: XxlJobLogGlue) => {
    confirmIfUnsaved(() => {
      setCode(rev.glueSource ?? '');
      setDiffRevision(null);
      message.info(t('jobCode.loadedNotice'));
    });
  };

  const formatTime = (val?: string | number | null) => {
    if (!val) return '-';
    const d = dayjs(val);
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : String(val);
  };

  if (isLoading) {
    return (
      <Card>
        <Skeleton active paragraph={{ rows: 10 }} />
      </Card>
    );
  }

  if (error || !jobInfo) {
    return (
      <Card>
        <Alert
          type="error"
          showIcon
          message={error instanceof Error ? error.message : t('common.operationFailed')}
          action={
            <Button size="small" onClick={() => navigate('/jobs')}>
              {t('jobCode.backToJobs')}
            </Button>
          }
        />
      </Card>
    );
  }

  if (jobInfo.glueType === 'BEAN') {
    return (
      <Card>
        <Alert
          type="warning"
          showIcon
          message={t('jobCode.beanNotSupported')}
          action={
            <Button size="small" onClick={() => navigate('/jobs')}>
              {t('jobCode.backToJobs')}
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="job-code-page">
      {/* Top Breadcrumb + Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Breadcrumb
            items={[
              {
                title: (
                  <Link to="/jobs" data-testid="jobcode-back-btn">
                    {t('nav.jobs')}
                  </Link>
                ),
              },
              { title: `#${jobInfo.id}` },
              { title: t('jobCode.title') },
            ]}
          />
          <Space wrap size="small">
            <Typography.Title level={4} style={{ margin: 0 }}>
              {jobInfo.name}
            </Typography.Title>
            <Tag color="geekblue">
              {t(`enums.glue.${jobInfo.glueType}`, { defaultValue: jobInfo.glueType })}
            </Tag>
            {hasUnsaved && <Tag color="warning">{t('jobCode.unsavedChanges')}</Tag>}
          </Space>
        </div>

        <Space>
          <Button
            icon={<CopyOutlined />}
            onClick={async () => {
              const ok = await copyText(code);
              if (ok) {
                message.success(t('common.copied'));
              } else {
                message.error(t('common.operationFailed'));
              }
            }}
            data-testid="jobcode-copy-btn"
          >
            {t('jobCode.copyCode')}
          </Button>
          {hasUnsaved && (
            <Button icon={<UndoOutlined />} onClick={handleRevert} data-testid="jobcode-revert-btn">
              {t('jobCode.revert')}
            </Button>
          )}
          <Button
            type="primary"
            icon={<SaveOutlined />}
            onClick={openSaveModal}
            data-testid="jobcode-save-btn"
          >
            {t('jobCode.saveCode')}
          </Button>
        </Space>
      </div>

      {/* Main IDE + Version History */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={18}>
          <MonacoCodeEditor
            value={code}
            language={language}
            onChange={setCode}
            onSave={openSaveModal}
          />
        </Col>

        <Col xs={24} lg={6}>
          <Card
            title={
              <Space>
                <HistoryOutlined />
                <span>{t('jobCode.versionHistory')}</span>
                <Tag style={{ marginInlineEnd: 0 }}>{revisions.length}</Tag>
              </Space>
            }
            styles={{ body: { padding: 12, maxHeight: 'calc(100vh - 295px)', overflowY: 'auto' } }}
            data-testid="jobcode-history-panel"
          >
            {revisions.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('jobCode.noHistory')} />
            ) : (
              <div className="flex flex-col gap-2.5">
                {revisions.map((rev, index) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-lg flex flex-col gap-2"
                    style={{
                      border: `1px solid ${token.colorBorderSecondary}`,
                      background: index === 0 ? token.colorPrimaryBg : token.colorFillQuaternary,
                    }}
                    data-testid={`jobcode-revision-${rev.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Typography.Text strong className="text-xs leading-5">
                        {rev.glueRemark || `#${rev.id}`}
                      </Typography.Text>
                      {index === 0 && (
                        <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 10 }}>
                          {t('jobCode.headBadge')}
                        </Tag>
                      )}
                    </div>
                    <Typography.Text type="secondary" className="xxl-mono" style={{ fontSize: 11 }}>
                      {formatTime(rev.updateTime || rev.addTime)}
                    </Typography.Text>
                    <Space size="small">
                      <Button
                        size="small"
                        icon={<DiffOutlined />}
                        onClick={() => setDiffRevision(rev)}
                        data-testid={`jobcode-diff-btn-${rev.id}`}
                      >
                        {t('jobCode.diffVersion')}
                      </Button>
                      <Button
                        size="small"
                        type="link"
                        icon={<RollbackOutlined />}
                        onClick={() => handleLoadRevision(rev)}
                        data-testid={`jobcode-load-btn-${rev.id}`}
                      >
                        {t('jobCode.loadVersion')}
                      </Button>
                    </Space>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Save Remark Modal */}
      <Modal
        open={saveModalOpen}
        onCancel={() => setSaveModalOpen(false)}
        onOk={() => void handleSaveSubmit()}
        confirmLoading={saving}
        title={t('jobCode.saveModalTitle')}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <div data-testid="jobcode-save-modal">
          <Form
            form={saveForm}
            layout="vertical"
            className="mt-4"
            onFinish={() => void handleSaveSubmit()}
          >
            <button type="submit" hidden />
            <Form.Item
              name="glueRemark"
              label={t('jobCode.remarkLabel')}
              rules={[
                { required: true, whitespace: true, message: t('jobCode.remarkPlaceholder') },
                {
                  validator(_, value?: string) {
                    const trimmed = (value ?? '').trim();
                    if (!trimmed || (trimmed.length >= 4 && trimmed.length <= 100)) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t('jobCode.remarkRule')));
                  },
                },
              ]}
            >
              <Input
                maxLength={100}
                showCount
                placeholder={t('jobCode.remarkPlaceholder')}
                data-testid="jobcode-remark-input"
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>

      {/* Diff Version Modal */}
      <Modal
        open={diffRevision !== null}
        onCancel={() => setDiffRevision(null)}
        width="min(1040px, 94vw)"
        destroyOnClose
        title={t('jobCode.diffModalTitle')}
        footer={[
          <Button key="close" onClick={() => setDiffRevision(null)}>
            {t('common.close')}
          </Button>,
          <Button
            key="load"
            type="primary"
            icon={<RollbackOutlined />}
            onClick={() => diffRevision && handleLoadRevision(diffRevision)}
            data-testid="jobcode-diff-load-btn"
          >
            {t('jobCode.loadIntoEditor')}
          </Button>,
        ]}
      >
        <div data-testid="jobcode-diff-modal">
          {diffRevision && (
            <MonacoDiffViewer
              original={diffRevision.glueSource ?? ''}
              modified={code}
              language={language}
              originalLabel={diffRevision.glueRemark || `#${diffRevision.id}`}
              modifiedLabel={jobInfo.name}
            />
          )}
        </div>
      </Modal>

      {/* Unsaved Changes SPA Navigation Blocker Modal */}
      <Modal
        open={blocker.state === 'blocked'}
        title={t('jobCode.unsavedLeaveTitle')}
        okText={t('jobCode.discard')}
        okButtonProps={{ danger: true }}
        cancelText={t('common.cancel')}
        onOk={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        <div data-testid="jobcode-unsaved-modal">{t('jobCode.unsavedLeaveDesc')}</div>
      </Modal>
    </div>
  );
}
