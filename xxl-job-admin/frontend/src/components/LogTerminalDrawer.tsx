import { CopyOutlined, ReloadOutlined, StopOutlined, SyncOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Descriptions,
  Drawer,
  Popconfirm,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchLogDetail, fetchLogDetailCat, killLog } from '../api/client';
import type { XxlJobLogDTO } from '../types/api';
import { copyText } from '../utils/clipboard';
import { type ParsedLine, parseSafeFormattedLines } from '../utils/safeText';

interface LogTerminalDrawerProps {
  log: XxlJobLogDTO | null;
  open: boolean;
  onClose: () => void;
  onKilled?: () => void;
}

export function LogTerminalDrawer({ log, open, onClose, onKilled }: LogTerminalDrawerProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();

  const [lines, setLines] = useState<ParsedLine[]>([]);
  const [rawPlainBuffer, setRawPlainBuffer] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [isEnd, setIsEnd] = useState(false);
  const [pollFailed, setPollFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [killing, setKilling] = useState(false);
  const [liveLog, setLiveLog] = useState<XxlJobLogDTO | null>(log);

  const fromLineRef = useRef<number>(1);
  const failCountRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const timerRef = useRef<number | null>(null);
  const terminalRef = useRef<HTMLDivElement | null>(null);
  const activeLogIdRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setStreaming(false);
  }, []);

  const pullNextChunk = useCallback(
    async (targetLogId: number, reset = false) => {
      if (inFlightRef.current && !reset) return;
      inFlightRef.current = true;

      if (reset) {
        fromLineRef.current = 1;
        failCountRef.current = 0;
        setLines([]);
        setRawPlainBuffer('');
        setIsEnd(false);
        setPollFailed(false);
        setErrorText(null);
      }

      const expectedFrom = fromLineRef.current;

      try {
        const res = await fetchLogDetailCat(targetLogId, expectedFrom);
        if (activeLogIdRef.current !== targetLogId) return;

        failCountRef.current = 0;
        setPollFailed(false);
        setErrorText(null);

        if (res && typeof res.toLineNum === 'number') {
          if (res.fromLineNum === expectedFrom && res.logContent) {
            const parsed = parseSafeFormattedLines(res.logContent);
            const plainChunk = parsed.map((l) => l.segments.map((s) => s.text).join('')).join('\n');
            setLines((prev) => [...prev, ...parsed]);
            setRawPlainBuffer((prev) => (prev ? `${prev}\n${plainChunk}` : plainChunk));
          }
          if (res.fromLineNum === expectedFrom && res.toLineNum >= expectedFrom) {
            fromLineRef.current = res.toLineNum + 1;
          }
          const ended = Boolean(res.isEnd ?? res.end);
          if (ended) {
            setIsEnd(true);
            stopPolling();
            try {
              const detail = await fetchLogDetail(targetLogId);
              if (detail?.log && activeLogIdRef.current === targetLogId) {
                setLiveLog(detail.log);
              }
            } catch {
              // non-fatal
            }
          }
        }
      } catch (err) {
        if (activeLogIdRef.current !== targetLogId) return;
        failCountRef.current += 1;
        const msg = err instanceof Error ? err.message : t('common.operationFailed');
        setErrorText(msg);
        if (failCountRef.current >= 5) {
          setPollFailed(true);
          stopPolling();
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [stopPolling, t],
  );

  useEffect(() => {
    setLiveLog(log);
  }, [log]);

  useEffect(() => {
    if (!open || !log) {
      activeLogIdRef.current = null;
      inFlightRef.current = false;
      stopPolling();
      return;
    }

    activeLogIdRef.current = log.id;
    inFlightRef.current = false;
    setStreaming(true);
    void pullNextChunk(log.id, true);

    timerRef.current = window.setInterval(() => {
      if (activeLogIdRef.current === log.id) {
        void pullNextChunk(log.id, false);
      }
    }, 1500);

    return () => {
      activeLogIdRef.current = null;
      inFlightRef.current = false;
      stopPolling();
    };
  }, [open, log, pullNextChunk, stopPolling]);

  const lineCount = lines.length;
  useEffect(() => {
    if (autoScroll && lineCount > 0 && terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [lineCount, autoScroll]);

  const handleManualRefresh = async () => {
    if (!log) return;
    setRefreshing(true);
    try {
      await pullNextChunk(log.id, false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopy = async () => {
    const ok = await copyText(rawPlainBuffer);
    if (ok) {
      message.success(t('common.copied'));
    } else {
      message.error(t('common.operationFailed'));
    }
  };

  const handleKill = async () => {
    if (!log) return;
    setKilling(true);
    try {
      await killLog(log.id);
      message.success(t('logs.killSuccess'));
      onKilled?.();
      const detail = await fetchLogDetail(log.id);
      if (detail?.log) {
        setLiveLog(detail.log);
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common.operationFailed'));
    } finally {
      setKilling(false);
    }
  };

  const isRunning = liveLog ? liveLog.triggerCode === 200 && liveLog.handleCode === 0 : false;

  const renderStatusTag = () => {
    if (pollFailed) {
      return <Tag color="error">{t('logs.terminalPollFailed')}</Tag>;
    }
    if (streaming && !isEnd) {
      return (
        <Tag icon={<SyncOutlined spin />} color="processing">
          {t('logs.terminalStreaming')}
        </Tag>
      );
    }
    const handleCode = liveLog?.handleCode ?? 0;
    const tagColor = handleCode === 200 ? 'success' : handleCode !== 0 ? 'error' : 'default';
    return <Tag color={tagColor}>{t('logs.terminalEnded')}</Tag>;
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(920px, 94vw)"
      destroyOnClose
      title={
        <Space>
          <span>{t('logs.terminalTitle')}</span>
          {liveLog && <Tag className="xxl-mono">#{liveLog.id}</Tag>}
          {renderStatusTag()}
        </Space>
      }
      extra={
        <Space>
          <Space size={6}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('logs.terminalAutoScroll')}
            </Typography.Text>
            <Switch
              size="small"
              checked={autoScroll}
              onChange={setAutoScroll}
              data-testid="terminal-autoscroll-toggle"
            />
          </Space>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={refreshing}
            onClick={() => void handleManualRefresh()}
            data-testid="terminal-refresh-btn"
          >
            {t('common.refresh')}
          </Button>
          <Button
            size="small"
            icon={<CopyOutlined />}
            onClick={handleCopy}
            disabled={!rawPlainBuffer}
            data-testid="terminal-copy-btn"
          >
            {t('logs.terminalCopy')}
          </Button>
          {isRunning && (
            <Popconfirm
              title={t('logs.killConfirm', { id: liveLog?.id })}
              onConfirm={handleKill}
              okButtonProps={{ danger: true, loading: killing }}
            >
              <Button
                size="small"
                danger
                icon={<StopOutlined />}
                loading={killing}
                data-testid="terminal-kill-btn"
              >
                {t('logs.killJob')}
              </Button>
            </Popconfirm>
          )}
        </Space>
      }
    >
      <div className="flex flex-col h-full gap-3" data-testid="log-terminal-drawer">
        {liveLog && (
          <Descriptions
            size="small"
            bordered
            column={2}
            styles={{ label: { whiteSpace: 'nowrap' } }}
          >
            <Descriptions.Item label={t('logs.colJobId')}>
              <span className="xxl-mono">#{liveLog.jobId}</span>
            </Descriptions.Item>
            <Descriptions.Item label={t('logs.executorAddress')}>
              {liveLog.executorAddress ? (
                <Typography.Text copyable={{ text: liveLog.executorAddress }} className="xxl-mono">
                  {liveLog.executorAddress}
                </Typography.Text>
              ) : (
                <span className="xxl-mono">-</span>
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('logs.handler')}>
              {liveLog.executorHandler ? (
                <Typography.Text copyable={{ text: liveLog.executorHandler }} className="xxl-mono">
                  {liveLog.executorHandler}
                </Typography.Text>
              ) : (
                <span className="xxl-mono">-</span>
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('logs.colTriggerTime')}>
              {liveLog.triggerTime || '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('logs.colHandleTime')}>
              {liveLog.handleTime || '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('logs.terminalLinesLabel')}>
              <span className="xxl-mono">{lines.length}</span>
            </Descriptions.Item>
          </Descriptions>
        )}

        <div
          ref={terminalRef}
          data-testid="terminal-output"
          className="flex-1 overflow-auto rounded-lg p-4 xxl-mono text-xs leading-5"
          style={{
            background: '#0f1115',
            color: '#e6edf3',
            border: '1px solid #262c36',
            minHeight: 360,
          }}
        >
          {lines.length === 0 ? (
            <div style={{ color: '#8b949e' }}>
              {errorText
                ? `[${t('logs.terminalErrorPrefix')}] ${errorText}`
                : t('logs.terminalEmpty')}
            </div>
          ) : (
            lines.map((line, lineIdx) => (
              <div key={lineIdx} className="flex gap-3 hover:bg-white/5 px-1 rounded">
                <span
                  className="select-none text-right shrink-0"
                  style={{ color: '#6e7681', minWidth: 36 }}
                >
                  {lineIdx + 1}
                </span>
                <span className="whitespace-pre-wrap break-all">
                  {line.segments.map((seg, segIdx) =>
                    seg.bold ? (
                      <strong key={segIdx} style={{ color: '#ffffff' }}>
                        {seg.text}
                      </strong>
                    ) : (
                      <span key={segIdx}>{seg.text}</span>
                    ),
                  )}
                </span>
              </div>
            ))
          )}
          {errorText && lines.length > 0 && (
            <div className="mt-2 pt-2 border-t border-red-900/60" style={{ color: '#ff7875' }}>
              [{t('logs.terminalWarnPrefix')}] {errorText}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
