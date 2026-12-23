import dayjs from 'dayjs';
import 'dayjs/locale/en';
import 'dayjs/locale/zh-cn';
import 'dayjs/locale/zh-tw';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en';
import zhCN from './zh-CN';
import zhTC from './zh-TC';

export type SupportedLang = 'zh-CN' | 'zh-TC' | 'en';

export const LANG_STORAGE_KEY = 'xxljob.portal.lang';

export function normalizeLang(input?: string | null): SupportedLang {
  if (!input) return 'zh-CN';
  const lower = input.toLowerCase();
  if (lower.startsWith('en')) return 'en';
  if (
    lower.includes('tc') ||
    lower.includes('tw') ||
    lower.includes('hk') ||
    lower.includes('hant')
  ) {
    return 'zh-TC';
  }
  return 'zh-CN';
}

export function getInitialLang(): SupportedLang {
  if (typeof window === 'undefined') return 'zh-CN';
  const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
  if (stored) return normalizeLang(stored);
  return normalizeLang(window.navigator.language);
}

export function syncDayjsLocale(lang: SupportedLang): void {
  if (lang === 'en') {
    dayjs.locale('en');
  } else if (lang === 'zh-TC') {
    dayjs.locale('zh-tw');
  } else {
    dayjs.locale('zh-cn');
  }
}

const initialLang = getInitialLang();
syncDayjsLocale(initialLang);
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang === 'zh-TC' ? 'zh-Hant' : initialLang;
}

i18n.use(initReactI18next).init({
  resources: {
    'zh-CN': { translation: zhCN },
    'zh-TC': { translation: zhTC },
    en: { translation: en },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function changeAppLanguage(lang: SupportedLang): void {
  window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  syncDayjsLocale(lang);
  void i18n.changeLanguage(lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang === 'zh-TC' ? 'zh-Hant' : lang;
  }
}

export default i18n;
