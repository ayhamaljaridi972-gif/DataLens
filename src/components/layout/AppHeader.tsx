import { Languages, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

export function AppHeader() {
  const { locale, t, toggleLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-bg-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-navy-800)] text-[#f7f3eb] shadow-[var(--shadow-sm)]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.75" />
              <line x1="3" y1="9.5" x2="21" y2="9.5" stroke="currentColor" strokeWidth="1.75" />
              <line x1="9.5" y1="9.5" x2="9.5" y2="20" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="15.25" cy="14.75" r="2.25" fill="#d4b483" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-[var(--color-text-primary)] leading-tight">
              {t.app.name}
            </span>
            <span className="hidden text-xs text-[var(--color-text-muted)] sm:inline">
              {t.app.tagline}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
            {t.app.privacyBadge}
          </span>

          <Button
            size="sm"
            variant="secondary"
            onClick={toggleLocale}
            aria-label={t.nav.switchLanguage}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === 'en' ? t.nav.switchToArabic : t.nav.switchToEnglish}</span>
          </Button>

          <Button
            size="sm"
            variant="secondary"
            onClick={toggleTheme}
            aria-label={t.nav.toggleTheme}
            title={theme === 'light' ? t.nav.themeDark : t.nav.themeLight}
          >
            {theme === 'light' ? (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
