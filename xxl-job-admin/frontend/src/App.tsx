import { StyleProvider } from '@ant-design/cssinjs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider, Spin, theme } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCNLocale from 'antd/locale/zh_CN';
import zhTWLocale from 'antd/locale/zh_TW';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, RouterProvider, createHashRouter } from 'react-router';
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

function RootLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

function ProtectedShellLayout() {
  const isLoginPathname =
    typeof window !== 'undefined' &&
    window.location.pathname.endsWith('/v2/login') &&
    (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#');

  if (isLoginPathname) {
    return <Navigate to="/login" replace />;
  }

  return (
    <RequireAuth>
      <AppShell />
    </RequireAuth>
  );
}

const router = createHashRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        path: '/',
        element: <ProtectedShellLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'jobs', element: <JobsPage /> },
          { path: 'jobs/:id/code', element: <JobCodePage /> },
          { path: 'logs', element: <LogsPage /> },
          { path: 'executors', element: <ExecutorsPage /> },
          { path: 'users', element: <UsersPage /> },
        ],
      },
      { path: '*', element: <Navigate to="/dashboard" replace /> },
    ],
  },
]);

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
            <RouterProvider router={router} />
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
