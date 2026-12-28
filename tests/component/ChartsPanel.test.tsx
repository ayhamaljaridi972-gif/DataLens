import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChartsPanel } from '@/components/dashboard/ChartsPanel';
import {
  computeCategoryCounts,
  computeCompletenessBars,
  computeHistogram,
  computeScatterAnalysis,
  computeTypeBreakdown,
} from '@/components/dashboard/chartUtils';
import { I18nProvider } from '@/i18n';
import type { DatasetPreview } from '@/types/dataset';

const chartMockPreview: DatasetPreview = {
  metadata: {
    id: 'chart_test_1',
    fileName: 'sales.csv',
    format: 'csv',
    fileSizeBytes: 1024,
    rowCount: 6,
    columnCount: 3,
    delimiter: ',',
    encoding: 'utf-8',
    parsedAtIso: '2026-12-28T00:00:00.000Z',
    durationMs: 9,
  },
  columns: [
    { id: 'col_0', name: 'المنطقة', index: 0, inferredType: 'string', nullable: false },
    { id: 'col_1', name: 'الإيرادات', index: 1, inferredType: 'number', nullable: true },
    { id: 'col_2', name: 'الربح', index: 2, inferredType: 'number', nullable: false },
  ],
  rows: [
    ['الرياض', 100, 50],
    ['جدة', 200, 100],
    ['الرياض', 300, 150],
    ['دبي', 400, 200],
    ['الرياض', 500, 250],
    ['جدة', null, 300],
  ],
  profiles: [
    {
      column: { id: 'col_0', name: 'المنطقة', index: 0, inferredType: 'string', nullable: false },
      totalCount: 6,
      nonNullCount: 6,
      nullCount: 0,
      uniqueCount: 3,
    },
    {
      column: { id: 'col_1', name: 'الإيرادات', index: 1, inferredType: 'number', nullable: true },
      totalCount: 6,
      nonNullCount: 5,
      nullCount: 1,
      uniqueCount: 5,
      numeric: {
        count: 5,
        missingCount: 1,
        min: 100,
        max: 500,
        sum: 1500,
        mean: 300,
        varianceSample: 25000,
        stdDevSample: 158.1139,
        median: 300,
        q1: 200,
        q3: 400,
        iqr: 200,
      },
    },
    {
      column: { id: 'col_2', name: 'الربح', index: 2, inferredType: 'number', nullable: false },
      totalCount: 6,
      nonNullCount: 6,
      nullCount: 0,
      uniqueCount: 6,
      numeric: {
        count: 6,
        missingCount: 0,
        min: 50,
        max: 300,
        sum: 1050,
        mean: 175,
        varianceSample: 8750,
        stdDevSample: 93.5414,
        median: 175,
        q1: 112.5,
        q3: 237.5,
        iqr: 125,
      },
    },
  ],
  qualityReport: {
    issues: [],
    totalIssueCount: 0,
    errorCount: 0,
    warningCount: 0,
    truncated: false,
  },
};

describe('chartUtils', () => {
  it('computes histogram bins accurately and skips missing values', () => {
    const bins = computeHistogram([10, 20, 30, 40, 50, null], 5);
    expect(bins.length).toBe(5);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(5);
    expect(bins[0]?.min).toBe(10);
    expect(bins[4]?.max).toBe(50);
  });

  it('computes ranked category bars with Other bucket', () => {
    const bars = computeCategoryCounts(['A', 'B', 'A', 'C', 'D', 'A'], 2, 'Other');
    expect(bars.length).toBe(3);
    expect(bars[0]?.label).toBe('A');
    expect(bars[0]?.count).toBe(3);
    expect(bars[2]?.isOther).toBe(true);
    expect(bars[2]?.count).toBe(2);
  });

  it('computes Pearson correlation and linear regression for scatter data', () => {
    const scatter = computeScatterAnalysis([1, 2, 3, 4], [2, 4, 6, 8]);
    expect(scatter).not.toBeNull();
    expect(scatter?.correlation).toBeCloseTo(1, 6);
    expect(scatter?.slope).toBeCloseTo(2, 6);
    expect(scatter?.intercept).toBeCloseTo(0, 6);
  });

  it('computes completeness bars and type breakdown', () => {
    const bars = computeCompletenessBars(chartMockPreview.profiles);
    expect(bars[1]?.nullCount).toBe(1);
    expect(bars[1]?.completePct).toBeCloseTo((5 / 6) * 100, 4);

    const breakdown = computeTypeBreakdown(chartMockPreview.profiles);
    expect(breakdown[0]?.type).toBe('number');
    expect(breakdown[0]?.count).toBe(2);
  });
});

describe('ChartsPanel component', () => {
  it('renders tabs and switches between distribution, categories, scatter, and completeness', () => {
    render(
      <I18nProvider>
        <ChartsPanel preview={chartMockPreview} />
      </I18nProvider>,
    );

    expect(screen.getByText('Visual Analytics')).toBeInTheDocument();
    expect(screen.getByText('Summary & Spread')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    expect(screen.getByText('الرياض')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Correlation' }));
    expect(screen.getByText(/Pearson r/)).toBeInTheDocument();
    expect(screen.getByText('1.000')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Completeness' }));
    expect(screen.getByText(/Column Type Distribution/)).toBeInTheDocument();
  });
});
