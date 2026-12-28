import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  BarChart3,
  Cpu,
  Download,
  FileSpreadsheet,
  Lock,
  RotateCcw,
  Sigma,
  Upload,
  X,
} from 'lucide-react';
import { DataGrid } from '@/components/grid';
import { ChartsPanel } from '@/components/dashboard/ChartsPanel';
import { KpiCards } from '@/components/dashboard/KpiCards';
import { QualityReportPanel } from '@/components/dashboard/QualityReportPanel';
import { createSampleSalesFile } from '@/components/dashboard/sampleDataset';
import {
  serializePreviewToCsv,
  serializeSummaryToJson,
  triggerBrowserDownload,
} from '@/components/dashboard/exportUtils';
import { Button } from '@/components/ui/Button';
import { useDataEngine } from '@/hooks/useDataEngine';
import { useI18n } from '@/i18n';
import type { DatasetPreview } from '@/types/dataset';
import { AppError } from '@/types/errors';
import type { ParseProgressEvent } from '@/workers/workerClient';

type DelimiterOverride = 'auto' | ',' | ';' | '\t';
type EncodingOverride = 'auto' | 'utf-8' | 'windows-1256';

export function WorkspaceShell() {
  const { t, formatNumber } = useI18n();
  const engine = useDataEngine();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [progress, setProgress] = useState<ParseProgressEvent | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);

  const [sheetOverride, setSheetOverride] = useState<string>('');
  const [delimiterOverride, setDelimiterOverride] = useState<DelimiterOverride>('auto');
  const [encodingOverride, setEncodingOverride] = useState<EncodingOverride>('auto');

  const isBusy = activeRequestId !== null;

  const processFile = useCallback(
    async (
      file: File,
      overrides?: {
        sheetName?: string;
        delimiter?: DelimiterOverride;
        encoding?: EncodingOverride;
      },
    ) => {
      const requestId = `ui_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setSelectedFile(file);
      setErrorMessage(null);
      setActiveRequestId(requestId);
      setProgress({ stage: 'reading', percent: 5 });

      const nextSheet = overrides?.sheetName ?? (sheetOverride || undefined);
      const nextDelimiter = overrides?.delimiter ?? delimiterOverride;
      const nextEncoding = overrides?.encoding ?? encodingOverride;

      try {
        const result = await engine.parseFile(file, {
          requestId,
          previewRowLimit: 500,
          ...(nextSheet ? { sheetName: nextSheet } : {}),
          ...(nextDelimiter !== 'auto' ? { delimiter: nextDelimiter } : {}),
          ...(nextEncoding !== 'auto' ? { encoding: nextEncoding } : {}),
          onProgress: (evt) => setProgress(evt),
        });
        setPreview(result);
        setSheetOverride(result.metadata.sheetName ?? '');
      } catch (err) {
        if (err instanceof AppError) {
          if (err.code !== 'TASK_CANCELLED') {
            setErrorMessage(t.errors[err.code] ?? err.message);
          }
        } else {
          setErrorMessage(t.errors.PARSE_FAILED);
        }
      } finally {
        setActiveRequestId(null);
        setProgress(null);
      }
    },
    [engine, sheetOverride, delimiterOverride, encodingOverride, t.errors],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSheetOverride('');
      setDelimiterOverride('auto');
      setEncodingOverride('auto');
      void processFile(file, { sheetName: '', delimiter: 'auto', encoding: 'auto' });
    }
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      setSheetOverride('');
      setDelimiterOverride('auto');
      setEncodingOverride('auto');
      void processFile(file, { sheetName: '', delimiter: 'auto', encoding: 'auto' });
    }
  };

  const handleCancel = () => {
    if (activeRequestId) {
      engine.cancel(activeRequestId);
      setActiveRequestId(null);
      setProgress(null);
    }
  };

  const handleReset = () => {
    handleCancel();
    setSelectedFile(null);
    setPreview(null);
    setErrorMessage(null);
    setSheetOverride('');
    setDelimiterOverride('auto');
    setEncodingOverride('auto');
  };

  const handleExportCsv = () => {
    if (!preview) return;
    const baseName = preview.metadata.fileName.replace(/\.[^.]+$/, '');
    triggerBrowserDownload(
      serializePreviewToCsv(preview),
      `${baseName}_cleaned.csv`,
      'text/csv;charset=utf-8',
    );
  };

  const handleExportJson = () => {
    if (!preview) return;
    const baseName = preview.metadata.fileName.replace(/\.[^.]+$/, '');
    triggerBrowserDownload(
      serializeSummaryToJson(preview),
      `${baseName}_summary.json`,
      'application/json;charset=utf-8',
    );
  };

  const handleLoadSample = () => {
    setSheetOverride('');
    setDelimiterOverride('auto');
    setEncodingOverride('auto');
    const sample = createSampleSalesFile();
    void processFile(sample, { sheetName: '', delimiter: 'auto', encoding: 'auto' });
  };

  const pillars = [
    { icon: Cpu, title: t.home.pillars.workerTitle, body: t.home.pillars.workerBody },
    { icon: Sigma, title: t.home.pillars.accuracyTitle, body: t.home.pillars.accuracyBody },
    { icon: Lock, title: t.home.pillars.privacyTitle, body: t.home.pillars.privacyBody },
  ];

  const isCsvLike =
    preview?.metadata.format === 'csv' || preview?.metadata.format === 'tsv';
  const hasMultipleSheets =
    preview?.metadata.sheetNames && preview.metadata.sheetNames.length > 1;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8 sm:py-10">
      {!preview && (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-7 shadow-[var(--shadow-md)] sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-sand-accent)]">
            <span className="h-2 w-2 rounded-full bg-[var(--color-success)]" aria-hidden="true" />
            {t.home.eyebrow}
          </div>

          <h1 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-4xl leading-[1.2]">
            {t.home.title}
          </h1>

          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--color-text-secondary)]">
            {t.home.description}
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-7 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)]'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
              {isDragging ? t.upload.activeDrag : t.upload.title}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">{t.upload.subtitle}</p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
              aria-label={t.upload.browse}
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>{t.upload.browse}</span>
              </Button>
              <Button
                variant="secondary"
                disabled={isBusy}
                onClick={handleLoadSample}
              >
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                <span>{t.upload.trySample}</span>
              </Button>
              {isBusy && (
                <Button variant="secondary" onClick={handleCancel}>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>{t.upload.cancel}</span>
                </Button>
              )}
            </div>

            {isBusy && progress && (
              <div className="mt-5 w-full max-w-sm">
                <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                  <span>{t.status[progress.stage]}</span>
                  <span className="tabular-nums">{formatNumber(progress.percent)}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-accent)] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-2.5 text-sm text-[var(--color-danger)]"
            >
              {errorMessage}
            </div>
          )}

          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {pillars.map(({ icon: Icon, title, body }) => (
              <article
                key={title}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
                  {title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-muted)]">{body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {preview && (
        <div className="space-y-5">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-5 py-4 shadow-[var(--shadow-sm)]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                <FileSpreadsheet className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-[var(--color-text-primary)]">
                  {preview.metadata.fileName}
                </h1>
                <p className="text-xs text-[var(--color-text-muted)] tabular-nums">
                  {preview.metadata.format.toUpperCase()} ·{' '}
                  {formatNumber(preview.metadata.rowCount)} {t.grid.rowsSuffix} ·{' '}
                  {formatNumber(preview.metadata.columnCount)} {t.kpi.columns}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasMultipleSheets && selectedFile && (
                <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                  <span>{t.upload.sheetLabel}</span>
                  <select
                    value={sheetOverride || preview.metadata.sheetName || ''}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSheetOverride(next);
                      void processFile(selectedFile, { sheetName: next });
                    }}
                    disabled={isBusy}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  >
                    {preview.metadata.sheetNames?.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {isCsvLike && selectedFile && (
                <>
                  <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                    <span>{t.upload.delimiterLabel}</span>
                    <select
                      value={delimiterOverride}
                      onChange={(e) => {
                        const next = e.target.value as DelimiterOverride;
                        setDelimiterOverride(next);
                        void processFile(selectedFile, { delimiter: next });
                      }}
                      disabled={isBusy}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="auto">{t.upload.auto}</option>
                      <option value=",">{t.upload.comma}</option>
                      <option value=";">{t.upload.semicolon}</option>
                      <option value={'\t'}>{t.upload.tab}</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                    <span>{t.upload.encodingLabel}</span>
                    <select
                      value={encodingOverride}
                      onChange={(e) => {
                        const next = e.target.value as EncodingOverride;
                        setEncodingOverride(next);
                        void processFile(selectedFile, { encoding: next });
                      }}
                      disabled={isBusy}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="auto">{t.upload.auto}</option>
                      <option value="utf-8">{t.upload.utf8}</option>
                      <option value="windows-1256">{t.upload.win1256}</option>
                    </select>
                  </label>
                </>
              )}

              <Button size="sm" variant="secondary" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.export.csv}</span>
              </Button>
              <Button size="sm" variant="secondary" onClick={handleExportJson}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.export.json}</span>
              </Button>
              <Button size="sm" variant="primary" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.upload.reset}</span>
              </Button>
            </div>
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-2.5 text-sm text-[var(--color-danger)]"
            >
              {errorMessage}
            </div>
          )}

          <KpiCards preview={preview} />
          <ChartsPanel preview={preview} />
          <QualityReportPanel report={preview.qualityReport} />
          <DataGrid preview={preview} />
        </div>
      )}
    </main>
  );
}
