export const en = {
  app: {
    name: 'DataLens',
    tagline: 'Local-first spreadsheet & CSV analytical workbench',
    privacyBadge: '100% in-browser · Zero uploads',
  },
  nav: {
    switchLanguage: 'Switch language',
    switchToArabic: 'العربية',
    switchToEnglish: 'English',
    themeLight: 'Light mode',
    themeDark: 'Dark mode',
    toggleTheme: 'Toggle color theme',
  },
  status: {
    engineReady: 'Web Worker data engine ready',
    engineBusy: 'Processing off the main thread…',
    architectureReady: 'Architecture scaffolded and verified',
    reading: 'Reading file bytes…',
    parsing: 'Parsing rows off-thread…',
    profiling: 'Computing verified statistics…',
  },
  home: {
    eyebrow: 'Local-First Analytics',
    title: 'Precision analysis, entirely on your device.',
    description:
      'Built on a non-blocking Web Worker architecture for fast, crash-resilient CSV and Excel exploration on mid-range hardware. Full bilingual RTL/LTR support and verified numerical precision.',
    pillars: {
      workerTitle: 'Off-Thread Engine',
      workerBody:
        'Streaming CSV and Excel parsing plus statistical profiling execute inside dedicated Web Workers so the interface stays responsive.',
      accuracyTitle: 'Verified Math',
      accuracyBody:
        'Numerically stable algorithms (Welford online variance, exact quantiles) verified by automated unit and edge-case test suites.',
      privacyTitle: 'Local-First Reliability',
      privacyBody:
        'Files never leave your browser memory. Strict runtime validation and bounded memory budgets prevent tab crashes.',
    },
    dropzoneHint: 'Drop a CSV, TSV, XLSX, or XLS file above to inspect and analyze it locally.',
  },
  upload: {
    title: 'Drop your CSV or Excel file here',
    subtitle: 'Supports .csv, .tsv, .xlsx, and .xls up to 150 MB · Processed entirely in your browser',
    browse: 'Choose File',
    activeDrag: 'Release to analyze file',
    cancel: 'Cancel',
    reset: 'Load Another File',
    sheetLabel: 'Worksheet',
    delimiterLabel: 'Delimiter',
    encodingLabel: 'Encoding',
    auto: 'Auto-detect',
    comma: 'Comma (,)',
    semicolon: 'Semicolon (;)',
    tab: 'Tab (\\t)',
    utf8: 'UTF-8',
    win1256: 'Windows-1256 (Arabic)',
    reprocess: 'Apply',
  },
  kpi: {
    rows: 'Total Rows',
    columns: 'Columns',
    issues: 'Quality Issues',
    duration: 'Parse Time',
    msUnit: 'ms',
    formatLabel: 'Format',
    nulls: 'Null Cells',
  },
  quality: {
    title: 'Data Quality Report',
    clean: 'No data quality issues detected.',
    errors: 'Errors',
    warnings: 'Warnings',
    total: 'Total',
    truncatedNote: 'Showing capped sample issues to preserve browser memory.',
    colHeader: 'Column',
    rowHeader: 'Row',
    issueHeader: 'Issue',
    actionHeader: 'Suggested Action',
    fileScope: 'File',
    headerRow: 'Header',
  },
  grid: {
    title: 'Virtualized Data Preview',
    showingPrefix: 'Showing',
    of: 'of',
    rowsSuffix: 'rows',
    filterPlaceholder: 'Filter preview rows…',
    noRows: 'No rows match the current filter.',
    nullBadge: 'null',
    columnStats: 'Column Summary',
    mean: 'Mean',
    median: 'Median',
    stdDev: 'Std Dev',
    min: 'Min',
    max: 'Max',
    missing: 'Missing',
    unique: 'Unique',
  },
  export: {
    csv: 'Export Cleaned CSV',
    json: 'Export Summary JSON',
  },
  errors: {
    FILE_EMPTY: 'The selected file is empty.',
    FILE_TOO_LARGE: 'The selected file exceeds the safe in-browser memory limit.',
    UNSUPPORTED_FORMAT: 'Unsupported file format. Please use CSV, TSV, XLSX, or XLS.',
    PARSE_FAILED: 'Unable to parse the file safely.',
    WORKER_CRASHED: 'The background data engine encountered an unexpected error.',
    WORKER_TIMEOUT: 'Processing took too long and was stopped safely.',
    TASK_CANCELLED: 'Processing was cancelled.',
    INVALID_MESSAGE: 'Received an invalid message from the data engine.',
  },
} as const;

type DeepString<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : DeepString<T[K]>;
};

export type TranslationDictionary = DeepString<typeof en>;
