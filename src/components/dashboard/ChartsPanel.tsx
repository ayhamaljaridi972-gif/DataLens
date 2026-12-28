import { useMemo, useRef, useState } from 'react';
import { BarChart3, CheckCircle2, Download, LineChart, PieChart } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { ColumnProfile, DatasetPreview } from '@/types/dataset';
import {
  computeCategoryCounts,
  computeCompletenessBars,
  computeHistogram,
  computeScatterAnalysis,
  computeTypeBreakdown,
  extractColumnValues,
} from './chartUtils';
import { triggerBrowserDownload } from './exportUtils';

type ChartTab = 'distribution' | 'categories' | 'scatter' | 'completeness';

export interface ChartsPanelProps {
  readonly preview: DatasetPreview;
}

function formatAxisTick(value: number): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Number.isInteger(value)) return String(value);
  return abs >= 100 ? value.toFixed(0) : value.toFixed(1);
}

function getCorrelationStrength(
  r: number,
  labels: {
    strongPos: string;
    modPos: string;
    weak: string;
    modNeg: string;
    strongNeg: string;
  },
): string {
  if (r >= 0.7) return labels.strongPos;
  if (r >= 0.35) return labels.modPos;
  if (r <= -0.7) return labels.strongNeg;
  if (r <= -0.35) return labels.modNeg;
  return labels.weak;
}

const TYPE_COLOR_MAP: Record<ColumnProfile['column']['inferredType'], string> = {
  number: 'var(--color-accent)',
  integer: 'var(--color-navy-700)',
  date: 'var(--color-sand-accent)',
  boolean: 'var(--color-success)',
  string: '#4d7c8a',
  empty: 'var(--color-warning)',
};

export function ChartsPanel({ preview }: ChartsPanelProps) {
  const { t, formatNumber } = useI18n();
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  const numericColumns = useMemo(
    () =>
      preview.profiles.filter(
        (p) => p.column.inferredType === 'number' || p.column.inferredType === 'integer',
      ),
    [preview.profiles],
  );

  const categoricalColumns = useMemo(
    () =>
      preview.profiles.filter((p) => p.column.inferredType !== 'empty'),
    [preview.profiles],
  );

  const preferredCatColumn = useMemo(() => {
    const nonNumeric = categoricalColumns.find(
      (p) =>
        p.column.inferredType === 'string' ||
        p.column.inferredType === 'boolean' ||
        p.column.inferredType === 'date',
    );
    return nonNumeric ?? categoricalColumns[0] ?? null;
  }, [categoricalColumns]);

  const initialTab: ChartTab =
    numericColumns.length > 0 ? 'distribution' : categoricalColumns.length > 0 ? 'categories' : 'completeness';

  const [activeTab, setActiveTab] = useState<ChartTab>(initialTab);
  const [distColId, setDistColId] = useState<string>(numericColumns[0]?.column.id ?? '');
  const [binCount, setBinCount] = useState<number>(8);
  const [catColId, setCatColId] = useState<string>(preferredCatColumn?.column.id ?? '');
  const [topN, setTopN] = useState<number>(8);
  const [scatterXId, setScatterXId] = useState<string>(numericColumns[0]?.column.id ?? '');
  const [scatterYId, setScatterYId] = useState<string>(
    numericColumns[1]?.column.id ?? numericColumns[0]?.column.id ?? '',
  );

  const [hoveredBin, setHoveredBin] = useState<number | null>(null);
  const [hoveredCat, setHoveredCat] = useState<number | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  const resolvedDistProfile =
    numericColumns.find((p) => p.column.id === distColId) ?? numericColumns[0] ?? null;
  const resolvedCatProfile =
    categoricalColumns.find((p) => p.column.id === catColId) ?? preferredCatColumn;
  const resolvedScatterX =
    numericColumns.find((p) => p.column.id === scatterXId) ?? numericColumns[0] ?? null;
  const resolvedScatterY =
    numericColumns.find((p) => p.column.id === scatterYId) ??
    numericColumns[1] ??
    numericColumns[0] ??
    null;

  const histogramBins = useMemo(() => {
    if (!resolvedDistProfile) return [];
    const values = extractColumnValues(preview, resolvedDistProfile.column.index);
    return computeHistogram(values, binCount);
  }, [preview, resolvedDistProfile, binCount]);

  const categoryBars = useMemo(() => {
    if (!resolvedCatProfile) return [];
    const values = extractColumnValues(preview, resolvedCatProfile.column.index);
    return computeCategoryCounts(values, topN, t.charts.otherBucket);
  }, [preview, resolvedCatProfile, topN, t.charts.otherBucket]);

  const scatterData = useMemo(() => {
    if (!resolvedScatterX || !resolvedScatterY || numericColumns.length < 2) return null;
    const xVals = extractColumnValues(preview, resolvedScatterX.column.index);
    const yVals = extractColumnValues(preview, resolvedScatterY.column.index);
    return computeScatterAnalysis(xVals, yVals);
  }, [preview, resolvedScatterX, resolvedScatterY, numericColumns.length]);

  const completenessBars = useMemo(
    () => computeCompletenessBars(preview.profiles),
    [preview.profiles],
  );

  const typeBreakdown = useMemo(
    () => computeTypeBreakdown(preview.profiles),
    [preview.profiles],
  );

  const handleDownloadSvg = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serialized = new XMLSerializer().serializeToString(clone);
    const baseName = preview.metadata.fileName.replace(/\.[^.]+$/, '');
    triggerBrowserDownload(serialized, `${baseName}_${activeTab}_chart.svg`, 'image/svg+xml;charset=utf-8');
  };

  const tabs: { id: ChartTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'distribution', label: t.charts.tabDistribution, icon: BarChart3 },
    { id: 'categories', label: t.charts.tabCategories, icon: PieChart },
    { id: 'scatter', label: t.charts.tabScatter, icon: LineChart },
    { id: 'completeness', label: t.charts.tabCompleteness, icon: CheckCircle2 },
  ];

  const isSampledPreview = preview.metadata.rowCount > preview.rows.length;

  return (
    <section
      aria-label={t.charts.title}
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--shadow-sm)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            {t.charts.title}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
            {t.charts.subtitle}
            {isSampledPreview
              ? ` · ${t.charts.previewNote} (${formatNumber(preview.rows.length)} / ${formatNumber(preview.metadata.rowCount)})`
              : ''}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={handleDownloadSvg}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.charts.downloadSvg}</span>
        </Button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t.charts.title}
        className="mt-4 flex flex-wrap gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-1"
      >
        {tabs.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(id);
                setHoveredBin(null);
                setHoveredCat(null);
                setHoveredPoint(null);
              }}
              className={`inline-flex flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Chart Body */}
      <div ref={svgContainerRef} className="mt-5">
        {activeTab === 'distribution' && (
          <div className="space-y-4">
            {numericColumns.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
                {t.charts.noNumericColumns}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="font-medium">{t.charts.columnLabel}</span>
                    <select
                      value={resolvedDistProfile?.column.id ?? ''}
                      onChange={(e) => {
                        setDistColId(e.target.value);
                        setHoveredBin(null);
                      }}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                    >
                      {numericColumns.map((p) => (
                        <option key={p.column.id} value={p.column.id}>
                          {p.column.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="font-medium">{t.charts.binsLabel}</span>
                    <input
                      type="range"
                      min={5}
                      max={16}
                      value={binCount}
                      onChange={(e) => setBinCount(Number(e.target.value))}
                      className="w-24 accent-[var(--color-accent)]"
                    />
                    <span className="tabular-nums font-medium text-[var(--color-text-primary)]">
                      {formatNumber(binCount)}
                    </span>
                  </label>
                </div>

                {histogramBins.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
                    {t.charts.noDataForColumn}
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4">
                      {(() => {
                        const width = 640;
                        const height = 270;
                        const pad = { top: 20, right: 20, bottom: 48, left: 44 };
                        const innerW = width - pad.left - pad.right;
                        const innerH = height - pad.top - pad.bottom;
                        const maxCount = Math.max(...histogramBins.map((b) => b.count), 1);
                        const barGap = 6;
                        const barW = Math.max(
                          8,
                          (innerW - barGap * (histogramBins.length - 1)) / histogramBins.length,
                        );
                        const ticks = [0, 0.25, 0.5, 0.75, 1];
                        const activeBin = hoveredBin !== null ? histogramBins[hoveredBin] : null;

                        return (
                          <div>
                            <div className="mb-2 flex h-5 items-center justify-between text-xs text-[var(--color-text-secondary)]">
                              <span className="font-medium text-[var(--color-text-primary)]">
                                {resolvedDistProfile?.column.name}
                              </span>
                              {activeBin ? (
                                <span className="tabular-nums">
                                  {t.charts.rangeLabel}: <strong>{activeBin.label}</strong> ·{' '}
                                  {t.charts.countLabel}: <strong>{formatNumber(activeBin.count)}</strong>{' '}
                                  ({activeBin.percent.toFixed(1)}%)
                                </span>
                              ) : (
                                <span className="text-[var(--color-text-muted)]">
                                  {formatNumber(
                                    histogramBins.reduce((s, b) => s + b.count, 0),
                                  )}{' '}
                                  {t.grid.rowsSuffix}
                                </span>
                              )}
                            </div>

                            <svg
                              viewBox={`0 0 ${width} ${height}`}
                              className="h-auto w-full select-none"
                              style={{ direction: 'ltr' }}
                              role="img"
                              aria-label={`${t.charts.tabDistribution}: ${resolvedDistProfile?.column.name ?? ''}`}
                            >
                              {ticks.map((ratio) => {
                                const y = pad.top + innerH - ratio * innerH;
                                return (
                                  <g key={ratio}>
                                    <line
                                      x1={pad.left}
                                      y1={y}
                                      x2={width - pad.right}
                                      y2={y}
                                      stroke="var(--color-border)"
                                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                                    />
                                    <text
                                      x={pad.left - 8}
                                      y={y + 4}
                                      textAnchor="end"
                                      fontSize="10"
                                      fill="var(--color-text-muted)"
                                    >
                                      {formatAxisTick(Math.round(maxCount * ratio))}
                                    </text>
                                  </g>
                                );
                              })}

                              {histogramBins.map((bin, i) => {
                                const x = pad.left + i * (barW + barGap);
                                const barH = (bin.count / maxCount) * innerH;
                                const y = pad.top + innerH - barH;
                                const isHovered = hoveredBin === i;
                                return (
                                  <g
                                    key={`${bin.label}-${i}`}
                                    onMouseEnter={() => setHoveredBin(i)}
                                    onMouseLeave={() => setHoveredBin(null)}
                                    className="cursor-pointer"
                                  >
                                    <rect
                                      x={x}
                                      y={y}
                                      width={barW}
                                      height={Math.max(0, barH)}
                                      rx={5}
                                      fill={
                                        isHovered
                                          ? 'var(--color-sand-accent)'
                                          : 'var(--color-accent)'
                                      }
                                      opacity={hoveredBin === null || isHovered ? 0.92 : 0.45}
                                    />
                                    {bin.count > 0 && (
                                      <text
                                        x={x + barW / 2}
                                        y={y - 5}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="600"
                                        fill="var(--color-text-secondary)"
                                      >
                                        {bin.count}
                                      </text>
                                    )}
                                    {(histogramBins.length <= 8 || i % 2 === 0 || i === histogramBins.length - 1) && (
                                      <text
                                        x={x + barW / 2}
                                        y={height - 16}
                                        textAnchor="middle"
                                        fontSize="9.5"
                                        fill="var(--color-text-muted)"
                                      >
                                        {formatAxisTick(bin.min)}
                                      </text>
                                    )}
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Box Plot & Descriptive Stats Summary */}
                    {resolvedDistProfile?.numeric && (
                      <div className="flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                            {t.charts.boxPlotTitle}
                          </h3>
                          {(() => {
                            const s = resolvedDistProfile.numeric;
                            const span = s.max - s.min || 1;
                            const pos = (v: number) => 20 + ((v - s.min) / span) * 200;
                            return (
                              <svg viewBox="0 0 240 68" className="mt-3 h-auto w-full" style={{ direction: 'ltr' }}>
                                <line
                                  x1={pos(s.min)}
                                  y1={30}
                                  x2={pos(s.max)}
                                  y2={30}
                                  stroke="var(--color-text-muted)"
                                  strokeWidth="2"
                                />
                                <line
                                  x1={pos(s.min)}
                                  y1={18}
                                  x2={pos(s.min)}
                                  y2={42}
                                  stroke="var(--color-text-muted)"
                                  strokeWidth="2"
                                />
                                <line
                                  x1={pos(s.max)}
                                  y1={18}
                                  x2={pos(s.max)}
                                  y2={42}
                                  stroke="var(--color-text-muted)"
                                  strokeWidth="2"
                                />
                                <rect
                                  x={pos(s.q1)}
                                  y={14}
                                  width={Math.max(4, pos(s.q3) - pos(s.q1))}
                                  height={32}
                                  rx={4}
                                  fill="var(--color-accent)"
                                  fillOpacity="0.22"
                                  stroke="var(--color-accent)"
                                  strokeWidth="2"
                                />
                                <line
                                  x1={pos(s.median)}
                                  y1={14}
                                  x2={pos(s.median)}
                                  y2={46}
                                  stroke="var(--color-sand-accent)"
                                  strokeWidth="3"
                                />
                                <text x={pos(s.min)} y={60} textAnchor="middle" fontSize="9.5" fill="var(--color-text-muted)">
                                  {formatAxisTick(s.min)}
                                </text>
                                <text x={pos(s.max)} y={60} textAnchor="middle" fontSize="9.5" fill="var(--color-text-muted)">
                                  {formatAxisTick(s.max)}
                                </text>
                              </svg>
                            );
                          })()}
                        </div>

                        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                          {[
                            [t.grid.mean, resolvedDistProfile.numeric.mean],
                            [t.grid.median, resolvedDistProfile.numeric.median],
                            [t.grid.stdDev, resolvedDistProfile.numeric.stdDevSample],
                            [t.charts.iqr, resolvedDistProfile.numeric.iqr],
                            [t.charts.q1, resolvedDistProfile.numeric.q1],
                            [t.charts.q3, resolvedDistProfile.numeric.q3],
                            [t.grid.min, resolvedDistProfile.numeric.min],
                            [t.grid.max, resolvedDistProfile.numeric.max],
                          ].map(([label, val]) => (
                            <div
                              key={String(label)}
                              className="flex items-center justify-between border-b border-[var(--color-border)]/70 pb-1"
                            >
                              <dt className="text-[var(--color-text-muted)]">{label}</dt>
                              <dd className="font-mono-tabular font-semibold text-[var(--color-text-primary)]">
                                {Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="font-medium">{t.charts.columnLabel}</span>
                <select
                  value={resolvedCatProfile?.column.id ?? ''}
                  onChange={(e) => {
                    setCatColId(e.target.value);
                    setHoveredCat(null);
                  }}
                  className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                >
                  {categoricalColumns.map((p) => (
                    <option key={p.column.id} value={p.column.id}>
                      {p.column.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="font-medium">{t.charts.topCategoriesLabel}</span>
                <select
                  value={topN}
                  onChange={(e) => setTopN(Number(e.target.value))}
                  className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                >
                  <option value={5}>5</option>
                  <option value={8}>8</option>
                  <option value={12}>12</option>
                  <option value={15}>15</option>
                </select>
              </label>
            </div>

            {categoryBars.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
                {t.charts.noDataForColumn}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4">
                {(() => {
                  const maxCount = Math.max(...categoryBars.map((b) => b.count), 1);
                  const rowH = 34;
                  const width = 760;
                  const labelW = 190;
                  const rightPad = 110;
                  const trackW = width - labelW - rightPad;
                  const height = Math.max(120, categoryBars.length * rowH + 20);

                  return (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="h-auto w-full select-none"
                      style={{ direction: 'ltr' }}
                      role="img"
                      aria-label={`${t.charts.tabCategories}: ${resolvedCatProfile?.column.name ?? ''}`}
                    >
                      {categoryBars.map((bar, i) => {
                        const y = 12 + i * rowH;
                        const w = Math.max(4, (bar.count / maxCount) * trackW);
                        const isHovered = hoveredCat === i;
                        const displayLabel =
                          bar.label.length > 26 ? `${bar.label.slice(0, 24)}…` : bar.label;

                        return (
                          <g
                            key={`${bar.label}-${i}`}
                            onMouseEnter={() => setHoveredCat(i)}
                            onMouseLeave={() => setHoveredCat(null)}
                            className="cursor-pointer"
                          >
                            <text
                              x={labelW - 12}
                              y={y + 15}
                              textAnchor="end"
                              fontSize="11.5"
                              fontWeight={isHovered ? '700' : '500'}
                              fill="var(--color-text-primary)"
                            >
                              {displayLabel}
                            </text>
                            <rect
                              x={labelW}
                              y={y + 2}
                              width={trackW}
                              height={18}
                              rx={6}
                              fill="var(--color-bg-subtle)"
                            />
                            <rect
                              x={labelW}
                              y={y + 2}
                              width={w}
                              height={18}
                              rx={6}
                              fill={
                                bar.isOther
                                  ? 'var(--color-text-muted)'
                                  : isHovered
                                    ? 'var(--color-sand-accent)'
                                    : 'var(--color-accent)'
                              }
                              opacity={hoveredCat === null || isHovered ? 0.94 : 0.45}
                            />
                            <text
                              x={labelW + trackW + 10}
                              y={y + 15}
                              fontSize="11"
                              fontWeight="600"
                              fill="var(--color-text-secondary)"
                            >
                              {formatNumber(bar.count)} ({bar.percent.toFixed(1)}%)
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {activeTab === 'scatter' && (
          <div className="space-y-4">
            {numericColumns.length < 2 ? (
              <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
                {t.charts.needTwoNumericColumns}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                      <span className="font-medium">{t.charts.xAxisLabel}</span>
                      <select
                        value={resolvedScatterX?.column.id ?? ''}
                        onChange={(e) => {
                          setScatterXId(e.target.value);
                          setHoveredPoint(null);
                        }}
                        className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        {numericColumns.map((p) => (
                          <option key={p.column.id} value={p.column.id}>
                            {p.column.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                      <span className="font-medium">{t.charts.yAxisLabel}</span>
                      <select
                        value={resolvedScatterY?.column.id ?? ''}
                        onChange={(e) => {
                          setScatterYId(e.target.value);
                          setHoveredPoint(null);
                        }}
                        className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        {numericColumns.map((p) => (
                          <option key={p.column.id} value={p.column.id}>
                            {p.column.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {scatterData?.correlation !== null && scatterData?.correlation !== undefined && (
                    <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-3 py-1 text-xs">
                      <span className="text-[var(--color-text-muted)]">
                        {t.charts.correlationLabel}:
                      </span>
                      <span className="font-mono-tabular font-bold text-[var(--color-text-primary)]">
                        {scatterData.correlation.toFixed(3)}
                      </span>
                      <span className="font-medium text-[var(--color-sand-accent)]">
                        ·{' '}
                        {getCorrelationStrength(scatterData.correlation, {
                          strongPos: t.charts.strengthStrongPos,
                          modPos: t.charts.strengthModPos,
                          weak: t.charts.strengthWeak,
                          modNeg: t.charts.strengthModNeg,
                          strongNeg: t.charts.strengthStrongNeg,
                        })}
                      </span>
                    </div>
                  )}
                </div>

                {!scatterData ? (
                  <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
                    {t.charts.notEnoughPairs}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4">
                    {(() => {
                      const width = 760;
                      const height = 310;
                      const pad = { top: 20, right: 24, bottom: 48, left: 56 };
                      const innerW = width - pad.left - pad.right;
                      const innerH = height - pad.top - pad.bottom;

                      const xSpan = scatterData.xMax - scatterData.xMin || 1;
                      const ySpan = scatterData.yMax - scatterData.yMin || 1;
                      const sx = (v: number) => pad.left + ((v - scatterData.xMin) / xSpan) * innerW;
                      const sy = (v: number) =>
                        pad.top + innerH - ((v - scatterData.yMin) / ySpan) * innerH;

                      const ticks = [0, 0.25, 0.5, 0.75, 1];
                      const activePoint =
                        hoveredPoint !== null ? scatterData.points[hoveredPoint] : null;

                      return (
                        <div>
                          <div className="mb-2 flex h-5 items-center justify-between text-xs text-[var(--color-text-secondary)]">
                            <span>
                              {resolvedScatterX?.column.name} × {resolvedScatterY?.column.name}
                            </span>
                            {activePoint ? (
                              <span className="font-mono-tabular">
                                {t.charts.rowLabel} #{formatNumber(activePoint.rowIndex)}: (
                                <strong>{formatAxisTick(activePoint.x)}</strong>,{' '}
                                <strong>{formatAxisTick(activePoint.y)}</strong>)
                              </span>
                            ) : (
                              scatterData.sampled && (
                                <span className="text-[var(--color-text-muted)]">
                                  {t.charts.sampledNote}
                                </span>
                              )
                            )}
                          </div>

                          <svg
                            viewBox={`0 0 ${width} ${height}`}
                            className="h-auto w-full select-none"
                            style={{ direction: 'ltr' }}
                            role="img"
                            aria-label={`${t.charts.tabScatter}: ${resolvedScatterX?.column.name ?? ''} vs ${resolvedScatterY?.column.name ?? ''}`}
                          >
                            {ticks.map((r) => {
                              const y = pad.top + innerH - r * innerH;
                              const x = pad.left + r * innerW;
                              return (
                                <g key={r}>
                                  <line
                                    x1={pad.left}
                                    y1={y}
                                    x2={width - pad.right}
                                    y2={y}
                                    stroke="var(--color-border)"
                                    strokeDasharray={r === 0 ? undefined : '3 3'}
                                  />
                                  <text
                                    x={pad.left - 8}
                                    y={y + 4}
                                    textAnchor="end"
                                    fontSize="10"
                                    fill="var(--color-text-muted)"
                                  >
                                    {formatAxisTick(scatterData.yMin + r * ySpan)}
                                  </text>
                                  <text
                                    x={x}
                                    y={height - 22}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="var(--color-text-muted)"
                                  >
                                    {formatAxisTick(scatterData.xMin + r * xSpan)}
                                  </text>
                                </g>
                              );
                            })}

                            {scatterData.slope !== null && scatterData.intercept !== null && (
                              <line
                                x1={sx(scatterData.xMin)}
                                y1={sy(scatterData.slope * scatterData.xMin + scatterData.intercept)}
                                x2={sx(scatterData.xMax)}
                                y2={sy(scatterData.slope * scatterData.xMax + scatterData.intercept)}
                                stroke="var(--color-sand-accent)"
                                strokeWidth="2"
                                strokeDasharray="6 4"
                              />
                            )}

                            {scatterData.points.map((pt, i) => {
                              const isHovered = hoveredPoint === i;
                              return (
                                <circle
                                  key={`${pt.rowIndex}-${i}`}
                                  cx={sx(pt.x)}
                                  cy={sy(pt.y)}
                                  r={isHovered ? 6 : 4}
                                  fill={isHovered ? 'var(--color-sand-accent)' : 'var(--color-accent)'}
                                  fillOpacity={hoveredPoint === null || isHovered ? 0.78 : 0.25}
                                  stroke="var(--color-bg-surface)"
                                  strokeWidth={isHovered ? 1.5 : 0.6}
                                  onMouseEnter={() => setHoveredPoint(i)}
                                  onMouseLeave={() => setHoveredPoint(null)}
                                  className="cursor-pointer"
                                />
                              );
                            })}

                            <text
                              x={pad.left + innerW / 2}
                              y={height - 4}
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="600"
                              fill="var(--color-text-secondary)"
                            >
                              {resolvedScatterX?.column.name}
                            </text>
                          </svg>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'completeness' && (
          <div className="space-y-4">
            {/* Column Type Distribution Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
                {t.charts.typesTitle}:
              </span>
              {typeBreakdown.map((item) => (
                <span
                  key={item.type}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: TYPE_COLOR_MAP[item.type] }}
                    aria-hidden="true"
                  />
                  <span>{t.charts.typeNames[item.type]}</span>
                  <span className="font-mono-tabular text-[var(--color-text-muted)]">
                    {formatNumber(item.count)} ({item.percent.toFixed(0)}%)
                  </span>
                </span>
              ))}
            </div>

            {/* Stacked Completeness Bars */}
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-4">
              {(() => {
                const width = 760;
                const rowH = 34;
                const labelW = 190;
                const rightPad = 115;
                const trackW = width - labelW - rightPad;
                const height = Math.max(120, completenessBars.length * rowH + 24);

                return (
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="h-auto w-full select-none"
                    style={{ direction: 'ltr' }}
                    role="img"
                    aria-label={t.charts.tabCompleteness}
                  >
                    {completenessBars.map((bar, i) => {
                      const y = 12 + i * rowH;
                      const completeW = (bar.completePct / 100) * trackW;
                      const missingW = (bar.missingPct / 100) * trackW;
                      const displayLabel =
                        bar.columnName.length > 26
                          ? `${bar.columnName.slice(0, 24)}…`
                          : bar.columnName;

                      return (
                        <g key={`${bar.columnName}-${i}`}>
                          <text
                            x={labelW - 12}
                            y={y + 15}
                            textAnchor="end"
                            fontSize="11.5"
                            fontWeight="500"
                            fill="var(--color-text-primary)"
                          >
                            {displayLabel}
                          </text>
                          <rect
                            x={labelW}
                            y={y + 2}
                            width={trackW}
                            height={18}
                            rx={6}
                            fill="var(--color-bg-subtle)"
                          />
                          {completeW > 0 && (
                            <rect
                              x={labelW}
                              y={y + 2}
                              width={completeW}
                              height={18}
                              rx={6}
                              fill="var(--color-success)"
                              fillOpacity="0.88"
                            />
                          )}
                          {missingW > 0 && (
                            <rect
                              x={labelW + completeW}
                              y={y + 2}
                              width={missingW}
                              height={18}
                              rx={4}
                              fill="var(--color-warning)"
                              fillOpacity="0.85"
                            />
                          )}
                          <text
                            x={labelW + trackW + 10}
                            y={y + 15}
                            fontSize="11"
                            fontWeight="600"
                            fill="var(--color-text-secondary)"
                          >
                            {bar.completePct.toFixed(1)}% {t.charts.completeLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
