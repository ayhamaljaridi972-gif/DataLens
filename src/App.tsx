import { AppHeader, WorkspaceShell } from '@/components';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <div className="min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] transition-colors">
          <AppHeader />
          <WorkspaceShell />
        </div>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
