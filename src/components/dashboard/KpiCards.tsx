import { AlertTriangle, Clock, Columns3, Rows3 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { DatasetPreview } from '@/types/dataset';

export interface KpiCardsProps {
  readonly preview: DatasetPreview;
}

export function KpiCards({ preview }: KpiCardsProps) {
  const { t, formatNumber } = useI18n();
  const { metadata, qualityReport } = preview;

  const cards = [
    {
      icon: Rows3,
      label: t.kpi.rows,
      value: formatNumber(metadata.rowCount),
      meta: metadata.format.toUpperCase(),
      tone: 'default' as const,
    },
    {
      icon: Columns3,
      label: t.kpi.columns,
      value: formatNumber(metadata.columnCount),
      meta: metadata.sheetName ?? (metadata.encoding ? metadata.encoding.toUpperCase() : ''),
      tone: 'default' as const,
    },
    {
      icon: AlertTriangle,
      label: t.kpi.issues,
      value: formatNumber(qualityReport.totalIssueCount),
      meta: `${t.quality.errors}: ${formatNumber(qualityReport.errorCount)} · ${t.quality.warnings}: ${formatNumber(qualityReport.warningCount)}`,
      tone:
        qualityReport.errorCount > 0
          ? ('danger' as const)
          : qualityReport.warningCount > 0
            ? ('warning' as const)
            : ('success' as const),
    },
    {
      icon: Clock,
      label: t.kpi.duration,
      value: `${formatNumber(metadata.durationMs)} ${t.kpi.msUnit}`,
      meta: metadata.delimiter
        ? `${t.upload.delimiterLabel}: ${metadata.delimiter === '\t' ? '\\t' : `"${metadata.delimiter}"`}`
        : '',
      tone: 'default' as const,
    },
  ];

  const toneClass = {
    default: 'text-[var(--color-accent)] bg-[var(--color-accent-soft)]',
    success: 'text-[var(--color-success)] bg-[var(--color-success)]/10',
    warning: 'text-[var(--color-warning)] bg-[var(--color-warning)]/10',
    danger: 'text-[var(--color-danger)] bg-[var(--color-danger)]/10',
  };

  return (
    <section aria-label="KPI summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(({ icon: Icon, label, value, meta, tone }) => (
        <article
          key={label}
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-text-muted)]">{label}</span>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${toneClass[tone]}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {value}
          </div>
          {meta && (
            <div className="mt-1 truncate text-xs text-[var(--color-text-muted)]">{meta}</div>
          )}
        </article>
      ))}
    </section>
  );
}
