import {
  BgColorsOutlined,
  ClockCircleOutlined,
  CloudServerOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Empty, Input, Modal, Tag, Typography, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { fetchBootstrap } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { usePortalTheme } from '../contexts/ThemeContext';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  description?: string;
  icon: ReactNode;
  keywords: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { setSurface } = usePortalTheme();
  const { token } = theme.useToken();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const { data: bootstrap } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: fetchBootstrap,
    enabled: open,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'nav-dashboard',
        group: t('commandPalette.navigation'),
        label: t('nav.dashboard'),
        icon: <DashboardOutlined />,
        keywords: 'dashboard overview report 报表 首页',
        action: () => navigate('/dashboard'),
      },
      {
        id: 'nav-jobs',
        group: t('commandPalette.navigation'),
        label: t('nav.jobs'),
        icon: <ClockCircleOutlined />,
        keywords: 'jobs task schedule cron 任务 调度',
        action: () => navigate('/jobs'),
      },
      {
        id: 'nav-logs',
        group: t('commandPalette.navigation'),
        label: t('nav.logs'),
        icon: <FileSearchOutlined />,
        keywords: 'logs execution history console 日志',
        action: () => navigate('/logs'),
      },
    ];

    if (isAdmin) {
      list.push(
        {
          id: 'nav-executors',
          group: t('commandPalette.navigation'),
          label: t('nav.executors'),
          icon: <CloudServerOutlined />,
          keywords: 'executors groups cluster nodes 执行器',
          action: () => navigate('/executors'),
        },
        {
          id: 'nav-users',
          group: t('commandPalette.navigation'),
          label: t('nav.users'),
          icon: <TeamOutlined />,
          keywords: 'users roles permissions 用户 权限',
          action: () => navigate('/users'),
        },
      );
    }

    list.push(
      {
        id: 'act-create-job',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.createJob'),
        icon: <PlusOutlined />,
        keywords: 'new create add job 新建 新增 任务',
        action: () => navigate('/jobs?action=create'),
      },
      {
        id: 'act-failed-logs',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.viewFailedLogs'),
        icon: <WarningOutlined />,
        keywords: 'failed error logs 失败 异常 日志',
        action: () => navigate('/logs?logStatus=2'),
      },
      {
        id: 'act-system',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.switchSystem'),
        icon: <BgColorsOutlined />,
        keywords: 'theme system auto 跟随系统 自动',
        action: () => setSurface('system'),
      },
      {
        id: 'act-light',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.switchLight'),
        icon: <BgColorsOutlined />,
        keywords: 'theme light mode 浅色 亮色',
        action: () => setSurface('light'),
      },
      {
        id: 'act-dark',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.switchDark'),
        icon: <BgColorsOutlined />,
        keywords: 'theme dark mode 深色 暗色',
        action: () => setSurface('dark'),
      },
      {
        id: 'act-glass',
        group: t('commandPalette.quickActions'),
        label: t('commandPalette.switchGlass'),
        icon: <BgColorsOutlined />,
        keywords: 'theme glass surface 玻璃 毛玻璃 磨砂',
        action: () => setSurface('glass'),
      },
    );

    if (bootstrap?.jobGroups) {
      for (const group of bootstrap.jobGroups) {
        list.push({
          id: `group-${group.id}`,
          group: t('commandPalette.executors'),
          label: group.name,
          description: group.appname,
          icon: <CloudServerOutlined />,
          keywords: `${group.name} ${group.appname} executor`,
          action: () => navigate(`/jobs?jobGroup=${group.id}`),
        });
      }
    }

    return list;
  }, [bootstrap?.jobGroups, isAdmin, navigate, setSurface, t]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  const runItem = (item: CommandItem) => {
    item.action();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      runItem(filtered[selectedIndex]);
    }
  };

  // Group filtered items preserving order
  const groups = useMemo(() => {
    const map = new Map<string, Array<{ item: CommandItem; flatIdx: number }>>();
    filtered.forEach((item, idx) => {
      const arr = map.get(item.group) ?? [];
      arr.push({ item, flatIdx: idx });
      map.set(item.group, arr);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={560}
      styles={{ body: { padding: 0 } }}
    >
      <div onKeyDown={handleKeyDown} className="flex flex-col" data-testid="command-palette-modal">
        <div
          className="px-4 py-3"
          style={{ borderBottom: `1px solid ${token.colorBorderSecondary}` }}
        >
          <Input
            autoFocus
            variant="borderless"
            size="large"
            prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
            placeholder={t('commandPalette.placeholder')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            data-testid="command-palette-input"
          />
        </div>
        <div className="max-h-96 overflow-y-auto p-2">
          {groups.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('commandPalette.empty')}
              className="my-8"
            />
          ) : (
            groups.map(([groupName, entries]) => (
              <div key={groupName} className="mb-2">
                <div
                  className="px-3 py-1 text-xs font-medium uppercase tracking-wider"
                  style={{ color: token.colorTextTertiary }}
                >
                  {groupName}
                </div>
                {entries.map(({ item, flatIdx }) => {
                  const active = flatIdx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => runItem(item)}
                      onMouseEnter={() => setSelectedIndex(flatIdx)}
                      data-testid={`cmd-item-${item.id}`}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left rounded-md transition-colors cursor-pointer border-0"
                      style={{
                        background: active ? token.colorPrimaryBg : 'transparent',
                        color: active ? token.colorPrimary : token.colorText,
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span style={{ fontSize: 15 }}>{item.icon}</span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      {item.description && (
                        <Typography.Text
                          type="secondary"
                          className="xxl-mono shrink-0"
                          style={{ fontSize: 12 }}
                        >
                          {item.description}
                        </Typography.Text>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div
          className="flex items-center justify-between px-4 py-2 text-xs"
          style={{
            borderTop: `1px solid ${token.colorBorderSecondary}`,
            color: token.colorTextTertiary,
          }}
        >
          <span>
            <Tag className="mr-1">↑↓</Tag>
            <Tag className="mr-1">Enter</Tag>
            <Tag>Esc</Tag>
          </span>
          <span>{t('commandPalette.footerBrand')}</span>
        </div>
      </div>
    </Modal>
  );
}
