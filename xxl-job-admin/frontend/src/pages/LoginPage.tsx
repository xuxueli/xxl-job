import { LockOutlined, RollbackOutlined, UserOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Checkbox, Form, Input, Space, Typography, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { loginApi } from '../api/client';
import { LanguageSwitcherControl, ThemeSwitcherControl } from '../components/ThemeLangControls';
import { XxlJobLogo } from '../components/XxlJobLogo';
import { useAuth } from '../contexts/AuthContext';

interface LoginFormValues {
  userName: string;
  password: string;
  remember: boolean;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { authenticated, contextPath, refreshMe } = useAuth();
  const { token } = theme.useToken();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authenticated) {
      if (window.location.pathname.endsWith('/v2/login')) {
        window.history.replaceState(null, '', `${contextPath}/v2/#/dashboard`);
      }
      navigate('/dashboard', { replace: true });
    }
  }, [authenticated, contextPath, navigate]);

  const handleFinish = async (values: LoginFormValues) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginApi(values.userName.trim(), values.password, values.remember);
      const predicate = (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== 'me';
      await queryClient.cancelQueries({ predicate });
      queryClient.removeQueries({ predicate });
      const nextMe = await refreshMe();
      const cp = nextMe?.contextPath ?? contextPath;
      if (window.location.pathname.endsWith('/v2/login')) {
        window.history.replaceState(null, '', `${cp}/v2/#/dashboard`);
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const legacyLoginUrl = `${contextPath || ''}/auth/login`;

  return (
    <div
      className="min-h-screen flex flex-col xxl-shell-layout"
      style={{ background: token.colorBgLayout }}
      data-testid="login-page"
    >
      {/* Top right Theme & Language controls */}
      <div className="flex items-center justify-end p-4">
        <Space size={4}>
          <ThemeSwitcherControl />
          <LanguageSwitcherControl />
        </Space>
      </div>

      {/* Center Card */}
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <Card
          className="w-full max-w-[400px] shadow-sm"
          styles={{ body: { padding: '32px 28px' } }}
        >
          <div className="flex flex-col items-center text-center mb-6">
            <XxlJobLogo size={44} textSize={22} showText />
            <Typography.Text type="secondary" style={{ fontSize: 13, marginTop: 10 }}>
              {t('auth.signInSubtitle')}
            </Typography.Text>
          </div>

          {errorMsg && (
            <Alert
              type="error"
              showIcon
              message={errorMsg}
              className="mb-4"
              data-testid="login-error-alert"
            />
          )}

          <Form<LoginFormValues>
            layout="vertical"
            initialValues={{ remember: true }}
            onFinish={handleFinish}
            requiredMark={false}
          >
            <Form.Item
              name="userName"
              label={t('auth.username')}
              rules={[{ required: true, message: t('auth.usernamePlaceholder') }]}
            >
              <Input
                size="large"
                maxLength={20}
                prefix={<UserOutlined style={{ color: token.colorTextTertiary }} />}
                placeholder={t('auth.usernamePlaceholder')}
                autoComplete="username"
                data-testid="login-username-input"
              />
            </Form.Item>

            <Form.Item
              name="password"
              label={t('auth.password')}
              rules={[{ required: true, message: t('auth.passwordPlaceholder') }]}
            >
              <Input.Password
                size="large"
                maxLength={20}
                prefix={<LockOutlined style={{ color: token.colorTextTertiary }} />}
                placeholder={t('auth.passwordPlaceholder')}
                autoComplete="current-password"
                data-testid="login-password-input"
              />
            </Form.Item>

            <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 20 }}>
              <Checkbox data-testid="login-remember-checkbox">{t('auth.rememberMe')}</Checkbox>
            </Form.Item>

            <Form.Item style={{ marginBottom: 12 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={submitting}
                data-testid="login-submit-btn"
              >
                {t('auth.signIn')}
              </Button>
            </Form.Item>
          </Form>

          <div className="text-center pt-2">
            <a
              href={legacyLoginUrl}
              data-testid="legacy-login-link"
              className="inline-flex items-center gap-1.5 text-xs no-underline"
              style={{ color: token.colorTextSecondary }}
            >
              <RollbackOutlined />
              <span>{t('auth.legacyLoginLink')}</span>
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
