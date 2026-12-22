import { StyleProvider } from '@ant-design/cssinjs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider, Spin, theme } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCNLocale from 'antd/locale/zh_CN';
import zhTWLocale from 'antd/locale/zh_TW';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { ThemeTokenBridge } from './components/ThemeTokenBridge';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, usePortalTheme } from './contexts/ThemeContext';
import { normalizeLang } from './i18n';
import { DashboardPage } from './pages/DashboardPage';
import { ExecutorsPage } from './pages/ExecutorsPage';
import { JobCodePage } from './pages/JobCodePage';
import { JobsPage } from './pages/JobsPage';
import { LoginPage } from './pages/LoginPage';
import { LogsPage } from './pages/LogsPage';
import { UsersPage } from './pages/UsersPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RequireAuth({ children }: { children: ReactNode }) {
  const { authenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  const isLoginPathname =
    typeof window !== 'undefined' &&
    window.location.pathname.endsWith('/v2/login') &&
    (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#');

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          isLoginPathname ? (
            <Navigate to="/login" replace />
          ) : (
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          )
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="jobs/:id/code" element={<JobCodePage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="executors" element={<ExecutorsPage />} />
        <Route path="users" element={<UsersPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

function ThemedRoot() {
  const { isDark, primaryColor } = usePortalTheme();
  const { i18n } = useTranslation();
  const lang = normalizeLang(i18n.language);

  const antdLocale = lang === 'en' ? enUS : lang === 'zh-TC' ? zhTWLocale : zhCNLocale;

  return (
    <StyleProvider layer>
      <ConfigProvider
        locale={antdLocale}
        theme={{
          cssVar: { key: 'xxl' },
          algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: primaryColor,
            borderRadius: 8,
            ...(isDark
              ? {
                  colorBgContainer: '#141414',
                  colorBgLayout: '#0a0a0a',
                }
              : {}),
          },
        }}
      >
        <ThemeTokenBridge />
        <AntApp>
          <QueryClientProvider client={queryClient}>
            <HashRouter>
              <AuthProvider>
                <AppRoutes />
              </AuthProvider>
            </HashRouter>
          </QueryClientProvider>
        </AntApp>
      </ConfigProvider>
    </StyleProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  );
}

export default App;
