import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type SurfaceMode = 'system' | 'light' | 'dark' | 'glass';
export type ResolvedSurface = 'light' | 'dark' | 'glass';

export const THEME_STORAGE_KEY = 'xxljob.portal.theme';
export const PRIMARY_COLOR_STORAGE_KEY = 'xxljob.portal.primaryColor';
export const DEFAULT_PRIMARY_COLOR = '#1677ff';
export const DEFAULT_SURFACE: SurfaceMode = 'system';

export const COLOR_PRESETS = [
  { name: 'Daybreak Blue', color: '#1677ff' },
  { name: 'Cyan', color: '#13c2c2' },
  { name: 'Polar Green', color: '#52c41a' },
  { name: 'Geek Blue', color: '#2f54eb' },
  { name: 'Sunset Orange', color: '#fa8c16' },
  { name: 'Dust Red', color: '#f5222d' },
] as const;

interface ThemeContextValue {
  surface: SurfaceMode;
  resolvedSurface: ResolvedSurface;
  primaryColor: string;
  isDark: boolean;
  setSurface: (mode: SurfaceMode) => void;
  setPrimaryColor: (hex: string) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialSurface(): SurfaceMode {
  if (typeof window === 'undefined') return DEFAULT_SURFACE;
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'system' || saved === 'light' || saved === 'dark' || saved === 'glass') {
    return saved;
  }
  return DEFAULT_SURFACE;
}

function readInitialPrimaryColor(): string {
  if (typeof window === 'undefined') return DEFAULT_PRIMARY_COLOR;
  const saved = window.localStorage.getItem(PRIMARY_COLOR_STORAGE_KEY);
  if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) {
    return saved;
  }
  return DEFAULT_PRIMARY_COLOR;
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [surface, setSurfaceState] = useState<SurfaceMode>(readInitialSurface);
  const [primaryColor, setPrimaryColorState] = useState<string>(readInitialPrimaryColor);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }, []);

  const resolvedSurface: ResolvedSurface =
    surface === 'system' ? (systemPrefersDark ? 'dark' : 'light') : surface;

  useEffect(() => {
    document.documentElement.dataset.surface = resolvedSurface;
  }, [resolvedSurface]);

  const setSurface = useCallback((mode: SurfaceMode) => {
    setSurfaceState(mode);
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  }, []);

  const setPrimaryColor = useCallback((hex: string) => {
    const clean = hex.trim();
    if (!clean) return;
    setPrimaryColorState(clean);
    window.localStorage.setItem(PRIMARY_COLOR_STORAGE_KEY, clean);
  }, []);

  const resetTheme = useCallback(() => {
    setSurfaceState(DEFAULT_SURFACE);
    setPrimaryColorState(DEFAULT_PRIMARY_COLOR);
    window.localStorage.setItem(THEME_STORAGE_KEY, DEFAULT_SURFACE);
    window.localStorage.setItem(PRIMARY_COLOR_STORAGE_KEY, DEFAULT_PRIMARY_COLOR);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      surface,
      resolvedSurface,
      primaryColor,
      isDark: resolvedSurface === 'dark',
      setSurface,
      setPrimaryColor,
      resetTheme,
    }),
    [surface, resolvedSurface, primaryColor, setSurface, setPrimaryColor, resetTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function usePortalTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('usePortalTheme must be used within ThemeProvider');
  }
  return ctx;
}
