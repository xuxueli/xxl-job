import { BgColorsOutlined, CheckOutlined, GlobalOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  Button,
  ColorPicker,
  Divider,
  Dropdown,
  Popover,
  Space,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { MenuProps } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COLOR_PRESETS, type SurfaceMode, usePortalTheme } from '../contexts/ThemeContext';
import { type SupportedLang, changeAppLanguage, normalizeLang } from '../i18n';

const LANG_OPTIONS: Array<{ key: SupportedLang; label: string; short: string }> = [
  { key: 'zh-CN', label: '简体中文', short: '简' },
  { key: 'zh-TC', label: '繁體中文', short: '繁' },
  { key: 'en', label: 'English', short: 'EN' },
];

export function ThemeSwitcherControl() {
  const { t } = useTranslation();
  const { surface, primaryColor, setSurface, setPrimaryColor, resetTheme } = usePortalTheme();
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);

  const surfaceOptions: Array<{
    mode: SurfaceMode;
    label: string;
    previewBg: string;
    previewBar: string;
  }> = [
    {
      mode: 'system',
      label: t('header.surfaceSystem'),
      previewBg: 'linear-gradient(135deg, #f5f5f5 50%, #141414 50%)',
      previewBar: 'linear-gradient(180deg, #ffffff 50%, #1f1f1f 50%)',
    },
    {
      mode: 'light',
      label: t('header.surfaceLight'),
      previewBg: '#f5f5f5',
      previewBar: '#ffffff',
    },
    {
      mode: 'dark',
      label: t('header.surfaceDark'),
      previewBg: '#0a0a0a',
      previewBar: '#141414',
    },
    {
      mode: 'glass',
      label: t('header.surfaceGlass'),
      previewBg: 'radial-gradient(rgba(0,0,0,0.12) 1px, transparent 1px), #eaecef',
      previewBar: 'rgba(255,255,255,0.82)',
    },
  ];

  const content = (
    <div className="w-68 p-1" data-testid="theme-popover-content">
      <div className="flex items-center justify-between mb-2">
        <Typography.Text strong style={{ fontSize: 12 }}>
          {t('header.surfaceMode')}
        </Typography.Text>
        <Button
          type="link"
          size="small"
          icon={<ReloadOutlined />}
          onClick={resetTheme}
          data-testid="theme-reset-btn"
          style={{ padding: 0, height: 'auto', fontSize: 12 }}
        >
          {t('header.resetTheme')}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-3">
        {surfaceOptions.map((opt) => {
          const active = surface === opt.mode;
          return (
            <button
              key={opt.mode}
              type="button"
              onClick={() => setSurface(opt.mode)}
              data-testid={`surface-option-${opt.mode}`}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg cursor-pointer transition-all"
              style={{
                border: active
                  ? `1.5px solid ${token.colorPrimary}`
                  : `1px solid ${token.colorBorderSecondary}`,
                background: active ? token.colorPrimaryBg : token.colorBgContainer,
                color: active ? token.colorPrimary : token.colorText,
              }}
            >
              <span
                className="w-full h-7 rounded border overflow-hidden flex"
                style={{
                  background: opt.previewBg,
                  backgroundSize: opt.mode === 'glass' ? '8px 8px' : undefined,
                  borderColor: token.colorBorderSecondary,
                }}
              >
                <span className="w-1/3 h-full" style={{ background: opt.previewBar }} />
              </span>
              <span className="text-xs font-medium whitespace-nowrap">{opt.label}</span>
            </button>
          );
        })}
      </div>

      <Divider style={{ margin: '10px 0' }} />

      <Typography.Text strong style={{ fontSize: 12 }} className="block mb-2">
        {t('header.accentColor')}
      </Typography.Text>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {COLOR_PRESETS.map((preset) => {
            const active = primaryColor.toLowerCase() === preset.color.toLowerCase();
            return (
              <Tooltip key={preset.color} title={preset.name}>
                <button
                  type="button"
                  aria-label={preset.name}
                  data-testid={`color-preset-${preset.color.slice(1)}`}
                  onClick={() => setPrimaryColor(preset.color)}
                  className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer border-0 transition-transform hover:scale-110"
                  style={{
                    background: preset.color,
                    outline: active ? `2px solid ${preset.color}` : 'none',
                    outlineOffset: 2,
                  }}
                >
                  {active && <CheckOutlined style={{ color: '#fff', fontSize: 11 }} />}
                </button>
              </Tooltip>
            );
          })}
        </div>

        <ColorPicker
          size="small"
          value={primaryColor}
          onChangeComplete={(c) => setPrimaryColor(c.toHexString())}
          data-testid="theme-custom-color-picker"
        />
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
    >
      <Tooltip title={t('header.theme')}>
        <Button
          type="text"
          icon={<BgColorsOutlined />}
          data-testid="theme-switcher"
          aria-label={t('header.theme')}
        />
      </Tooltip>
    </Popover>
  );
}

export function LanguageSwitcherControl() {
  const { i18n, t } = useTranslation();
  const currentLang = normalizeLang(i18n.language);
  const currentOption = LANG_OPTIONS.find((o) => o.key === currentLang) ?? LANG_OPTIONS[0];

  const items: MenuProps['items'] = LANG_OPTIONS.map((opt) => ({
    key: opt.key,
    label: (
      <Space className="justify-between w-full min-w-24" data-testid={`lang-option-${opt.key}`}>
        <span>{opt.label}</span>
        {opt.key === currentLang && <CheckOutlined style={{ fontSize: 12 }} />}
      </Space>
    ),
    onClick: () => changeAppLanguage(opt.key),
  }));

  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Button
        type="text"
        icon={<GlobalOutlined />}
        data-testid="lang-switcher"
        aria-label={t('header.language')}
      >
        <span className="text-xs font-medium">{currentOption.short}</span>
      </Button>
    </Dropdown>
  );
}
