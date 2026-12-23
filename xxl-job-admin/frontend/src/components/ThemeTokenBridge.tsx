import { theme } from 'antd';
import { useEffect } from 'react';

export function ThemeTokenBridge() {
  const { token } = theme.useToken();

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--xxl-bg-layout', token.colorBgLayout);
    root.style.setProperty('--xxl-bg-container', token.colorBgContainer);
    root.style.setProperty('--xxl-bg-elevated', token.colorBgElevated);
    root.style.setProperty('--xxl-text-primary', token.colorText);
    root.style.setProperty('--xxl-text-secondary', token.colorTextSecondary);
    root.style.setProperty('--xxl-text-tertiary', token.colorTextTertiary);
    root.style.setProperty('--xxl-border', token.colorBorderSecondary);
    root.style.setProperty('--xxl-primary', token.colorPrimary);
    root.style.setProperty('--xxl-primary-bg', token.colorPrimaryBg);
    root.style.setProperty('--xxl-success', token.colorSuccess);
    root.style.setProperty('--xxl-warning', token.colorWarning);
    root.style.setProperty('--xxl-error', token.colorError);
  }, [token]);

  return null;
}
