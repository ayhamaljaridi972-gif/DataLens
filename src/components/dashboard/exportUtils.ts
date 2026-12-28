import type { CellValue, DatasetPreview } from '@/types/dataset';

function escapeCsvCell(value: CellValue): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializePreviewToCsv(preview: DatasetPreview): string {
  const headerLine = preview.columns.map((c) => escapeCsvCell(c.name)).join(',');
  const dataLines = preview.rows.map((row) =>
    preview.columns.map((_, idx) => escapeCsvCell(row[idx] ?? null)).join(','),
  );
  // Prepend UTF-8 BOM so Excel opens Arabic headers cleanly
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function serializeSummaryToJson(preview: DatasetPreview): string {
  return JSON.stringify(
    {
      metadata: preview.metadata,
      columns: preview.columns,
      profiles: preview.profiles,
      qualityReport: preview.qualityReport,
    },
    null,
    2,
  );
}

export function triggerBrowserDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
