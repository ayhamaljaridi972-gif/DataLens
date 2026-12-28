import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { DataQualityReport } from '@/types/dataset';

export interface QualityReportPanelProps {
  readonly report: DataQualityReport;
}

export function QualityReportPanel({ report }: QualityReportPanelProps) {
  const { t, formatNumber } = useI18n();

  return (
    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">{t.quality.title}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2.5 py-0.5 text-[var(--color-text-secondary)] tabular-nums">
            {t.quality.total}: {formatNumber(report.totalIssueCount)}
          </span>
          <span className="rounded-full bg-[var(--color-danger)]/10 px-2.5 py-0.5 text-[var(--color-danger)] tabular-nums">
            {t.quality.errors}: {formatNumber(report.errorCount)}
          </span>
          <span className="rounded-full bg-[var(--color-warning)]/10 px-2.5 py-0.5 text-[var(--color-warning)] tabular-nums">
            {t.quality.warnings}: {formatNumber(report.warningCount)}
          </span>
        </div>
      </div>

      {report.issues.length === 0 ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--color-success)]/10 px-3.5 py-2.5 text-sm text-[var(--color-success)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.quality.clean}</span>
        </div>
      ) : (
        <>
          <div className="mt-4 max-h-64 overflow-auto rounded-lg border border-[var(--color-border)]">
            <table className="w-full border-collapse text-start text-xs">
              <thead className="sticky top-0 bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="px-3 py-2 text-start font-semibold">{t.quality.issueHeader}</th>
                  <th className="px-3 py-2 text-start font-semibold">{t.quality.colHeader}</th>
                  <th className="px-3 py-2 text-start font-semibold">{t.quality.rowHeader}</th>
                  <th className="px-3 py-2 text-start font-semibold">{t.quality.actionHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {report.issues.map((issue, idx) => (
                  <tr
                    key={`${issue.code}-${issue.rowIndex ?? 'f'}-${issue.columnName ?? 'c'}-${idx}`}
                    className="bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]"
                  >
                    <td className="px-3 py-2 align-top">
                      <div className="flex items-start gap-1.5">
                        {issue.severity === 'error' ? (
                          <AlertCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-danger)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-warning)]"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <div className="font-mono-tabular text-[11px] font-medium text-[var(--color-text-primary)]">
                            {issue.code}
                          </div>
                          <div className="mt-0.5 text-[var(--color-text-secondary)]">
                            {issue.message}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top text-[var(--color-text-secondary)]">
                      {issue.columnName ?? '—'}
                    </td>
                    <td className="px-3 py-2 align-top tabular-nums text-[var(--color-text-secondary)]">
                      {issue.rowIndex === null
                        ? t.quality.fileScope
                        : issue.rowIndex === 0
                          ? t.quality.headerRow
                          : formatNumber(issue.rowIndex)}
                    </td>
                    <td className="px-3 py-2 align-top text-[var(--color-text-muted)]">
                      {issue.suggestedAction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.truncated && (
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">{t.quality.truncatedNote}</p>
          )}
        </>
      )}
    </section>
  );
}
