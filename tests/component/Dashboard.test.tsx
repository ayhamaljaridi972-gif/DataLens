import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KpiCards } from '@/components/dashboard/KpiCards';
import { QualityReportPanel } from '@/components/dashboard/QualityReportPanel';
import { serializePreviewToCsv, serializeSummaryToJson } from '@/components/dashboard/exportUtils';
import { DataGrid } from '@/components/grid';
import { I18nProvider } from '@/i18n';
import type { DatasetPreview } from '@/types/dataset';

const mockPreview: DatasetPreview = {
  metadata: {
    id: 'test_1',
    fileName: 'sample_ar.csv',
    format: 'csv',
    fileSizeBytes: 512,
    rowCount: 2,
    columnCount: 2,
    delimiter: ',',
    encoding: 'utf-8',
    parsedAtIso: '2026-12-28T00:00:00.000Z',
    durationMs: 12,
  },
  columns: [
    { id: 'col_0', name: 'الاسم', index: 0, inferredType: 'string', nullable: false },
    { id: 'col_1', name: 'المبلغ', index: 1, inferredType: 'number', nullable: true },
  ],
  rows: [
    ['أحمد', 100.5],
    ['سارة', null],
  ],
  profiles: [
    {
      column: { id: 'col_0', name: 'الاسم', index: 0, inferredType: 'string', nullable: false },
      totalCount: 2,
      nonNullCount: 2,
      nullCount: 0,
      uniqueCount: 2,
    },
    {
      column: { id: 'col_1', name: 'المبلغ', index: 1, inferredType: 'number', nullable: true },
      totalCount: 2,
      nonNullCount: 1,
      nullCount: 1,
      uniqueCount: 1,
    },
  ],
  qualityReport: {
    issues: [
      {
        rowIndex: 2,
        columnName: 'المبلغ',
        severity: 'warning',
        code: 'SENTINEL_NULL',
        message: 'Sentinel missing value detected.',
        suggestedAction: 'Review missing value handling.',
      },
    ],
    totalIssueCount: 1,
    errorCount: 0,
    warningCount: 1,
    truncated: false,
  },
};

describe('Dashboard components & export', () => {
  it('renders KPI cards, QualityReportPanel, and virtualized DataGrid', () => {
    render(
      <I18nProvider>
        <KpiCards preview={mockPreview} />
        <QualityReportPanel report={mockPreview.qualityReport} />
        <DataGrid preview={mockPreview} />
      </I18nProvider>,
    );

    expect(screen.getByText('Total Rows')).toBeInTheDocument();
    expect(screen.getByText('Data Quality Report')).toBeInTheDocument();
    expect(screen.getByText('SENTINEL_NULL')).toBeInTheDocument();
    expect(screen.getByText('Virtualized Data Preview')).toBeInTheDocument();
    expect(screen.getByText('الاسم')).toBeInTheDocument();
  });

  it('serializes cleaned CSV with UTF-8 BOM and valid JSON summary', () => {
    const csv = serializePreviewToCsv(mockPreview);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('الاسم,المبلغ');
    expect(csv).toContain('أحمد,100.5');

    const json = JSON.parse(serializeSummaryToJson(mockPreview)) as {
      metadata: { rowCount: number };
      qualityReport: { warningCount: number };
    };
    expect(json.metadata.rowCount).toBe(2);
    expect(json.qualityReport.warningCount).toBe(1);
  });
});
