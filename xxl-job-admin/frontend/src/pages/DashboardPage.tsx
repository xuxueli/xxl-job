import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloudServerOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Row,
  Skeleton,
  Space,
  Statistic,
  Typography,
  theme,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { fetchBootstrap, fetchChartInfo } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import type { ChartInfoData } from '../types/api';

const { RangePicker } = DatePicker;

type PresetKey = 'today' | '7d' | '30d' | 'custom';

function getPresetRange(preset: Exclude<PresetKey, 'custom'>): [Dayjs, Dayjs] {
  const end = dayjs().endOf('day');
  if (preset === 'today') {
    return [dayjs().startOf('day'), end];
  }
  if (preset === '30d') {
    return [dayjs().subtract(29, 'day').startOf('day'), end];
  }
  return [dayjs().subtract(6, 'day').startOf('day'), end];
}

function TriggerTrendChart({ data }: { data: ChartInfoData }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const days = data.triggerDayList ?? [];
  const sucList = data.triggerDayCountSucList ?? [];
  const failList = data.triggerDayCountFailList ?? [];
  const runList = data.triggerDayCountRunningList ?? [];

  if (days.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard.noTrendData')} />;
  }

  const width = 760;
  const height = 270;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const totals = days.map((_, i) => (sucList[i] ?? 0) + (failList[i] ?? 0) + (runList[i] ?? 0));
  const maxVal = Math.max(4, ...totals);
  const niceMax = Math.ceil(maxVal / 4) * 4;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(niceMax * r));

  const slotW = plotW / days.length;
  const barW = Math.min(28, Math.max(6, slotW * 0.52));

  const getY = (val: number) => padTop + plotH - (val / niceMax) * plotH;

  // Build smooth total area line points
  const linePoints = days.map((_, i) => {
    const cx = padLeft + i * slotW + slotW / 2;
    const cy = getY(totals[i]);
    return `${cx},${cy}`;
  });
  const areaPath =
    days.length > 1
      ? `M ${padLeft + slotW / 2},${padTop + plotH} L ${linePoints.join(' L ')} L ${padLeft + (days.length - 1) * slotW + slotW / 2},${padTop + plotH} Z`
      : '';

  const labelStep = Math.max(1, Math.ceil(days.length / 8));
  const hovered = hoveredIdx !== null ? hoveredIdx : null;

  return (
    <div className="relative w-full" data-testid="dashboard-trend-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block overflow-visible"
        role="img"
        aria-label={t('dashboard.trendTitle')}
      >
        <title>{t('dashboard.trendTitle')}</title>
        {/* Grid lines & Y axis labels */}
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={token.colorBorderSecondary}
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={11}
                fill={token.colorTextTertiary}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Subtle area wash under total trend */}
        {areaPath && <path d={areaPath} fill={token.colorPrimary} fillOpacity={0.07} />}

        {/* Stacked bars: Success (bottom) + Running (middle) + Fail (top) */}
        {days.map((day, i) => {
          const suc = sucList[i] ?? 0;
          const run = runList[i] ?? 0;
          const fail = failList[i] ?? 0;

          const sucH = (suc / niceMax) * plotH;
          const runH = (run / niceMax) * plotH;
          const failH = (fail / niceMax) * plotH;

          const cx = padLeft + i * slotW + slotW / 2;
          const x = cx - barW / 2;

          const ySuc = padTop + plotH - sucH;
          const yRun = ySuc - runH;
          const yFail = yRun - failH;
          const isHovered = hovered === i;

          return (
            <g
              key={day}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {/* Hover highlight band */}
              <rect
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill={isHovered ? token.colorFillQuaternary : 'transparent'}
                rx={4}
              />

              {suc > 0 && (
                <rect
                  x={x}
                  y={ySuc}
                  width={barW}
                  height={sucH}
                  fill={token.colorSuccess}
                  fillOpacity={isHovered ? 1 : 0.85}
                  rx={run === 0 && fail === 0 ? 3 : 0}
                />
              )}
              {run > 0 && (
                <rect
                  x={x}
                  y={yRun}
                  width={barW}
                  height={runH}
                  fill={token.colorWarning}
                  fillOpacity={isHovered ? 1 : 0.85}
                  rx={fail === 0 ? 3 : 0}
                />
              )}
              {fail > 0 && (
                <rect
                  x={x}
                  y={yFail}
                  width={barW}
                  height={failH}
                  fill={token.colorError}
                  fillOpacity={isHovered ? 1 : 0.9}
                  rx={3}
                />
              )}

              {(i % labelStep === 0 || i === days.length - 1) && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize={11}
                  fill={isHovered ? token.colorText : token.colorTextTertiary}
                >
                  {day.slice(5)}
                </text>
              )}
            </g>
          );
        })}

        {/* Trend polyline */}
        {days.length > 1 && (
          <polyline
            fill="none"
            stroke={token.colorPrimary}
            strokeWidth={1.75}
            strokeOpacity={0.65}
            points={linePoints.join(' ')}
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Interactive Tooltip */}
      {hovered !== null && (
        <div
          className="absolute top-2 right-3 px-3 py-2 rounded-lg text-xs shadow-sm pointer-events-none"
          style={{
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <div className="font-semibold mb-1 xxl-mono">{days[hovered]}</div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: token.colorSuccess }}
              />
              {t('dashboard.statusSuccess')}
            </span>
            <strong className="xxl-mono">{sucList[hovered] ?? 0}</strong>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: token.colorError }}
              />
              {t('dashboard.statusFail')}
            </span>
            <strong className="xxl-mono">{failList[hovered] ?? 0}</strong>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: token.colorWarning }}
              />
              {t('dashboard.statusRunning')}
            </span>
            <strong className="xxl-mono">{runList[hovered] ?? 0}</strong>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center justify-center gap-6 mt-2 text-xs">
        <span className="flex items-center gap-1.5" style={{ color: token.colorTextSecondary }}>
          <span
            className="w-2.5 h-2.5 rounded-sm inline-block"
            style={{ background: token.colorSuccess }}
          />
          {t('dashboard.statusSuccess')} ({data.triggerCountSucTotal})
        </span>
        <span className="flex items-center gap-1.5" style={{ color: token.colorTextSecondary }}>
          <span
            className="w-2.5 h-2.5 rounded-sm inline-block"
            style={{ background: token.colorError }}
          />
          {t('dashboard.statusFail')} ({data.triggerCountFailTotal})
        </span>
        <span className="flex items-center gap-1.5" style={{ color: token.colorTextSecondary }}>
          <span
            className="w-2.5 h-2.5 rounded-sm inline-block"
            style={{ background: token.colorWarning }}
          />
          {t('dashboard.statusRunning')} ({data.triggerCountRunningTotal})
        </span>
      </div>
    </div>
  );
}

function StatusDonutChart({ data }: { data: ChartInfoData }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();

  const suc = data.triggerCountSucTotal ?? 0;
  const fail = data.triggerCountFailTotal ?? 0;
  const run = data.triggerCountRunningTotal ?? 0;
  const total = suc + fail + run;

  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total === 0) return [];
    const items = [
      { key: 'suc', value: suc, color: token.colorSuccess },
      { key: 'run', value: run, color: token.colorWarning },
      { key: 'fail', value: fail, color: token.colorError },
    ].filter((s) => s.value > 0);

    let offset = 0;
    return items.map((s) => {
      const length = (s.value / total) * circumference;
      const seg = { ...s, length, offset };
      offset += length;
      return seg;
    });
  }, [
    circumference,
    fail,
    run,
    suc,
    token.colorError,
    token.colorWarning,
    token.colorSuccess,
    total,
  ]);

  const pct = (v: number) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '0.0%');

  return (
    <div className="flex flex-col items-center gap-5" data-testid="dashboard-donut-chart">
      <div className="relative w-44 h-44 flex items-center justify-center">
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={t('dashboard.breakdownTitle')}
        >
          <title>{t('dashboard.breakdownTitle')}</title>
          <circle
            cx={80}
            cy={80}
            r={radius}
            fill="none"
            stroke={token.colorFillSecondary}
            strokeWidth={16}
          />
          {segments.map((seg) => (
            <circle
              key={seg.key}
              cx={80}
              cy={80}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={16}
              strokeDasharray={`${seg.length} ${circumference - seg.length}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-semibold xxl-mono" style={{ color: token.colorText }}>
            {total.toLocaleString()}
          </span>
          <span className="text-xs" style={{ color: token.colorTextTertiary }}>
            {t('dashboard.totalTriggersInRange')}
          </span>
        </div>
      </div>

      <div className="w-full flex flex-col gap-2">
        {[
          { label: t('dashboard.statusSuccess'), value: suc, color: token.colorSuccess },
          { label: t('dashboard.statusFail'), value: fail, color: token.colorError },
          { label: t('dashboard.statusRunning'), value: run, color: token.colorWarning },
        ].map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between px-3 py-1.5 rounded-md text-xs"
            style={{ background: token.colorFillQuaternary }}
          >
            <span className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ background: row.color }}
              />
              <span>{row.label}</span>
            </span>
            <span className="xxl-mono font-medium">
              {row.value.toLocaleString()}{' '}
              <span style={{ color: token.colorTextTertiary }}>({pct(row.value)})</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { token } = theme.useToken();

  const [preset, setPreset] = useState<PresetKey>('7d');
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => getPresetRange('7d'));

  const startDateStr = range[0].format('YYYY-MM-DD HH:mm:ss');
  const endDateStr = range[1].format('YYYY-MM-DD HH:mm:ss');

  const {
    data: bootstrap,
    isLoading: bootLoading,
    refetch: refetchBoot,
  } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: fetchBootstrap,
  });

  const {
    data: chartData,
    isLoading: chartLoading,
    refetch: refetchChart,
  } = useQuery({
    queryKey: ['chartInfo', startDateStr, endDateStr],
    queryFn: () => fetchChartInfo(startDateStr, endDateStr),
  });

  const summary = bootstrap?.dashboard;
  const hasLogs = Boolean(summary && summary.jobLogCount > 0);
  const successRate = hasLogs
    ? Number(((summary!.jobLogSuccessCount / summary!.jobLogCount) * 100).toFixed(1))
    : null;

  const selectPreset = (next: Exclude<PresetKey, 'custom'>) => {
    setPreset(next);
    setRange(getPresetRange(next));
  };

  return (
    <div className="flex flex-col gap-5" data-testid="dashboard-page">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('dashboard.title')}
        </Typography.Title>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            void refetchBoot();
            void refetchChart();
          }}
          data-testid="dashboard-refresh-btn"
        >
          {t('common.refresh')}
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card data-testid="kpi-total-jobs">
            <Skeleton loading={bootLoading} active paragraph={{ rows: 1 }}>
              <Statistic
                title={t('dashboard.totalJobs')}
                value={summary?.jobInfoCount ?? 0}
                prefix={<ClockCircleOutlined style={{ color: token.colorPrimary }} />}
              />
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card data-testid="kpi-total-executions">
            <Skeleton loading={bootLoading} active paragraph={{ rows: 1 }}>
              <Statistic
                title={t('dashboard.totalExecutions')}
                value={summary?.jobLogCount ?? 0}
                prefix={<ThunderboltOutlined style={{ color: token.colorWarning }} />}
              />
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card data-testid="kpi-success-rate">
            <Skeleton loading={bootLoading} active paragraph={{ rows: 1 }}>
              <Statistic
                title={t('dashboard.successRate')}
                value={successRate !== null ? successRate : '—'}
                precision={successRate !== null ? 1 : undefined}
                suffix={successRate !== null ? '%' : undefined}
                prefix={<CheckCircleOutlined style={{ color: token.colorSuccess }} />}
              />
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card data-testid="kpi-online-executors">
            <Skeleton loading={bootLoading} active paragraph={{ rows: 1 }}>
              <Statistic
                title={t('dashboard.onlineExecutors')}
                value={summary?.executorCount ?? 0}
                prefix={<CloudServerOutlined style={{ color: token.colorInfo }} />}
              />
            </Skeleton>
          </Card>
        </Col>
      </Row>

      {/* Charts Row */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16}>
          <Card
            title={t('dashboard.trendTitle')}
            extra={
              <Space wrap size="small">
                <Space size={4}>
                  <Button
                    size="small"
                    type={preset === 'today' ? 'primary' : 'default'}
                    onClick={() => selectPreset('today')}
                    data-testid="preset-today-btn"
                  >
                    {t('dashboard.presetToday')}
                  </Button>
                  <Button
                    size="small"
                    type={preset === '7d' ? 'primary' : 'default'}
                    onClick={() => selectPreset('7d')}
                    data-testid="preset-7d-btn"
                  >
                    {t('dashboard.preset7d')}
                  </Button>
                  <Button
                    size="small"
                    type={preset === '30d' ? 'primary' : 'default'}
                    onClick={() => selectPreset('30d')}
                    data-testid="preset-30d-btn"
                  >
                    {t('dashboard.preset30d')}
                  </Button>
                </Space>
                <RangePicker
                  size="small"
                  value={range}
                  allowClear={false}
                  onChange={(vals) => {
                    if (vals?.[0] && vals[1]) {
                      setPreset('custom');
                      setRange([vals[0].startOf('day'), vals[1].endOf('day')]);
                    }
                  }}
                  data-testid="dashboard-range-picker"
                />
              </Space>
            }
          >
            {chartLoading || !chartData ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <TriggerTrendChart data={chartData} />
            )}
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card title={t('dashboard.breakdownTitle')} className="h-full">
            {chartLoading || !chartData ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <StatusDonutChart data={chartData} />
            )}
          </Card>
        </Col>
      </Row>

      {/* Quick Navigation Row */}
      <Row gutter={[16, 16]}>
        <Col xs={24} md={isAdmin ? 8 : 12}>
          <Card
            hoverable
            onClick={() => navigate('/jobs?triggerStatus=1')}
            data-testid="quick-link-running-jobs"
          >
            <div className="flex items-center justify-between gap-3">
              <Space size="middle">
                <ClockCircleOutlined style={{ fontSize: 22, color: token.colorSuccess }} />
                <div>
                  <Typography.Text strong>{t('dashboard.viewRunningJobs')}</Typography.Text>
                  <div className="text-xs mt-0.5" style={{ color: token.colorTextSecondary }}>
                    {t('dashboard.viewRunningJobsDesc')}
                  </div>
                </div>
              </Space>
              <ArrowRightOutlined style={{ color: token.colorTextTertiary }} />
            </div>
          </Card>
        </Col>
        <Col xs={24} md={isAdmin ? 8 : 12}>
          <Card
            hoverable
            onClick={() => navigate('/logs?logStatus=2')}
            data-testid="quick-link-failed-logs"
          >
            <div className="flex items-center justify-between gap-3">
              <Space size="middle">
                <WarningOutlined style={{ fontSize: 22, color: token.colorError }} />
                <div>
                  <Typography.Text strong>{t('dashboard.viewFailedLogs')}</Typography.Text>
                  <div className="text-xs mt-0.5" style={{ color: token.colorTextSecondary }}>
                    {t('dashboard.viewFailedLogsDesc')}
                  </div>
                </div>
              </Space>
              <ArrowRightOutlined style={{ color: token.colorTextTertiary }} />
            </div>
          </Card>
        </Col>
        {isAdmin && (
          <Col xs={24} md={8}>
            <Card
              hoverable
              onClick={() => navigate('/executors')}
              data-testid="quick-link-executors"
            >
              <div className="flex items-center justify-between gap-3">
                <Space size="middle">
                  <CloudServerOutlined style={{ fontSize: 22, color: token.colorPrimary }} />
                  <div>
                    <Typography.Text strong>{t('dashboard.manageExecutors')}</Typography.Text>
                    <div className="text-xs mt-0.5" style={{ color: token.colorTextSecondary }}>
                      {t('dashboard.manageExecutorsDesc')}
                    </div>
                  </div>
                </Space>
                <ArrowRightOutlined style={{ color: token.colorTextTertiary }} />
              </div>
            </Card>
          </Col>
        )}
      </Row>
    </div>
  );
}
