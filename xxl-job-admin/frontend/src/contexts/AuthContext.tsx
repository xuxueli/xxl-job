import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { fetchMe, getContextPath, logoutApi, setUnauthorizedHandler } from '../api/client';
import { LANG_STORAGE_KEY, changeAppLanguage, normalizeLang } from '../i18n';
import type { MeInfo } from '../types/api';

interface AuthContextValue {
  me: MeInfo | null;
  loading: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  contextPath: string;
  refreshMe: () => Promise<MeInfo | null>;
  logout: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const lastAuthUserRef = useRef<string | null>(null);

  const clearUserQueries = useCallback(() => {
    const predicate = (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== 'me';
    void queryClient.cancelQueries({ predicate });
    queryClient.removeQueries({ predicate });
  }, [queryClient]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  // Purge user-scoped cache whenever authentication drops or switches to a different account
  useEffect(() => {
    if (data?.authenticated) {
      const currentUser = data.username ?? '';
      if (lastAuthUserRef.current !== null && lastAuthUserRef.current !== currentUser) {
        clearUserQueries();
      }
      lastAuthUserRef.current = currentUser;
    } else if (data && !data.authenticated) {
      if (lastAuthUserRef.current !== null) {
        clearUserQueries();
        lastAuthUserRef.current = null;
      }
    }
  }, [clearUserQueries, data]);

  // Sync serverI18n once if user has not manually chosen a language
  useEffect(() => {
    if (data?.serverI18n && !window.localStorage.getItem(LANG_STORAGE_KEY)) {
      changeAppLanguage(normalizeLang(data.serverI18n));
    }
  }, [data?.serverI18n]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      lastAuthUserRef.current = null;
      void queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData<MeInfo>(['me'], {
        authenticated: false,
        contextPath: getContextPath(),
      });
      if (location.pathname !== '/login') {
        navigate('/login', { replace: true });
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [location.pathname, navigate, queryClient]);

  const refreshMe = useCallback(async () => {
    const result = await refetch();
    return result.data ?? null;
  }, [refetch]);

  const logout = useCallback(async (): Promise<boolean> => {
    let serverLogoutOk = true;
    try {
      await logoutApi();
    } catch {
      serverLogoutOk = false;
    } finally {
      lastAuthUserRef.current = null;
      void queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData<MeInfo>(['me'], {
        authenticated: false,
        contextPath: getContextPath(),
      });
      navigate('/login', { replace: true });
    }
    return serverLogoutOk;
  }, [navigate, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      me: data ?? null,
      loading: isLoading,
      authenticated: Boolean(data?.authenticated),
      isAdmin: Boolean(data?.isAdmin),
      contextPath: data?.contextPath ?? getContextPath(),
      refreshMe,
      logout,
    }),
    [data, isLoading, refreshMe, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
