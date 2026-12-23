import { theme } from 'antd';
import { usePortalTheme } from '../contexts/ThemeContext';

interface XxlJobLogoProps {
  size?: number;
  textSize?: number;
  showText?: boolean;
  subtitle?: string;
}

export function XxlJobLogo({
  size = 28,
  textSize = 16,
  showText = false,
  subtitle,
}: XxlJobLogoProps) {
  const { token } = theme.useToken();
  const { isDark } = usePortalTheme();

  const brandPrimary = isDark ? '#5CC991' : '#49B07D';
  const brandAccent = isDark ? '#40B278' : '#329463';

  return (
    <span className="inline-flex items-center gap-2.5 select-none" data-testid="xxljob-logo">
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="XXL-JOB"
        className="shrink-0"
      >
        <title>XXL-JOB</title>
        <path
          d="M 12.2 35.2 C 18.8 16.5 37.8 5.2 58.2 8.2 C 79.4 11.4 94 30.2 93.4 51.4 C 92.8 73.2 75.2 91.6 52.8 93 C 30.8 94.3 11.4 78.8 7.6 57 C 6.2 49.2 6.8 41.2 9.4 34.2 C 8.4 41.6 8.8 49.4 11 56.6 C 16.2 74.6 34 87.2 52.8 86.4 C 72.2 85.5 87.2 69.8 87.6 50.6 C 88 31.8 74.4 15.6 56 13.4 C 38.8 11.3 21.6 20.6 14 36.2 Z"
          fill={brandPrimary}
        />
        <path
          d="M 88.6 71.2 C 83.4 80.8 74.2 88.2 63.2 91.8 C 58.2 93.4 53.2 94.2 48.2 94.2 C 55.8 92.5 63.4 89.2 70.2 84.2 C 77.6 78.7 83.8 71.6 88.8 63.6 C 89.8 66 89.7 68.9 88.6 71.2 Z"
          fill={brandAccent}
        />
        <g transform="translate(50 50.5) scale(0.88 0.94) translate(-52.5 -51)">
          <path
            d="M 20.5 39 H 30.2 V 41.6 H 27.6 L 32.5 48.3 L 37.3 41.6 H 34.8 V 39 H 43.2 V 41.6 H 40.8 L 34.3 50.4 L 41.3 60.2 H 43.8 V 62.8 H 34.1 V 60.2 H 36.8 L 31.8 52.8 L 26.7 60.2 H 29.2 V 62.8 H 20.4 V 60.2 H 22.9 L 29.6 50.8 L 23.1 41.6 H 20.5 Z"
            fill={brandPrimary}
          />
          <path
            d="M 44.6 39 H 54.3 V 41.6 H 51.7 L 56.6 48.3 L 61.4 41.6 H 58.9 V 39 H 67.3 V 41.6 H 64.9 L 58.4 50.4 L 65.4 60.2 H 67.9 V 62.8 H 58.2 V 60.2 H 60.9 L 55.9 52.8 L 50.8 60.2 H 53.3 V 62.8 H 44.5 V 60.2 H 47 L 53.7 50.8 L 47.2 41.6 H 44.6 Z"
            fill={brandPrimary}
          />
          <path
            d="M 68.8 39 H 78.2 V 41.6 H 75.5 V 59.8 H 81.2 L 82.6 55.8 H 85.2 L 84.2 62.8 H 68.8 V 60.2 H 71.5 V 41.6 H 68.8 Z"
            fill={brandPrimary}
          />
        </g>
      </svg>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span
            className="font-semibold tracking-tight"
            style={{ fontSize: textSize, color: token.colorText }}
          >
            XXL-JOB
          </span>
          {subtitle && (
            <span style={{ fontSize: 11, color: token.colorTextSecondary }}>{subtitle}</span>
          )}
        </span>
      )}
    </span>
  );
}
