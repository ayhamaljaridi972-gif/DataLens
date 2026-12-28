import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ar } from './ar';
import { en, type TranslationDictionary } from './en';

export type Locale = 'en' | 'ar';
export type TextDirection = 'ltr' | 'rtl';

const STORAGE_KEY = 'datalens.lang';

const DICTIONARIES: Record<Locale, TranslationDictionary> = {
  en,
  ar,
};

export interface I18nContextValue {
  readonly locale: Locale;
  readonly dir: TextDirection;
  readonly t: TranslationDictionary;
  readonly setLocale: (next: Locale) => void;
  readonly toggleLocale: () => void;
  readonly formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') {
    return 'en';
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage access errors (private browsing / restricted contexts)
  }
  return document.documentElement.lang === 'ar' ? 'ar' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);
  const dir: TextDirection = locale === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage access errors
    }
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === 'en' ? 'ar' : 'en'));
  }, []);

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => {
      const intlLocale = locale === 'ar' ? 'ar-EG' : 'en-US';
      return new Intl.NumberFormat(intlLocale, options).format(value);
    },
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir,
      t: DICTIONARIES[locale],
      setLocale,
      toggleLocale,
      formatNumber,
    }),
    [locale, dir, setLocale, toggleLocale, formatNumber],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
