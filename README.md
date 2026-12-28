# DataLens

A local-first, zero-upload browser workbench for analyzing CSV, TSV, and Excel (`.xlsx` / `.xls`) files with Web Worker processing, verified descriptive statistics, and a bilingual **Arabic (RTL) / English (LTR)** interface in **Light / Dark** navy-and-cream themes.

## User Guide

1. **Upload a File**: Drag and drop a `.csv`, `.tsv`, `.xlsx`, or `.xls` file onto the dropzone, or click **Choose File**.
2. **Override Parsing Options**:
   - **CSV / TSV**: Switch **Delimiter** (`Auto`, `,`, `;`, `\t`) or **Encoding** (`Auto`, `UTF-8`, `Windows-1256 (Arabic)`) and the worker re-parses cleanly.
   - **Excel**: Select any worksheet from the **Worksheet** dropdown on multi-sheet workbooks.
3. **Inspect KPIs & Data Quality**: Review row/column counts, parse time, total/error/warning counts, and the capped **Data Quality Report** showing issue codes and suggested actions.
4. **Explore the Virtualized Grid**: Filter preview rows live and click any column header to sort. Only visible rows are rendered to the DOM via `@tanstack/react-virtual`.
5. **Export Results**: Download a UTF-8 BOM **Cleaned CSV** preview or a **Summary JSON** containing metadata, inferred schemas, statistical profiles, and the quality report.
6. **Language & Theme**: Toggle between **العربية (RTL)** / **English (LTR)** and **Light / Dark** modes from the header; preferences persist in `localStorage`.

## Developer Guide

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Strict TypeScript check
npx tsc --noEmit

# Run automated tests (use --maxWorkers=2 on mid-range/Windows hosts)
npx vitest run --maxWorkers=2

# Run large-row CSV parse & memory reset benchmark (default 50,000 rows)
node scripts/benchmark.mjs 50000

# Build production bundle for Netlify
npm run build
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the data flow, memory-management strategy, and testing/QA policy.

## File Limits & Security Notes

- **Maximum File Size**: `150 MB` (`MAX_FILE_SIZE_BYTES` in `src/validators/fileValidator.ts`) to prevent out-of-memory tab crashes on mid-range hardware.
- **Zero Uploads**: All parsing and calculations run in browser memory inside a dedicated Web Worker using transferable `ArrayBuffer` messages.
- **SheetJS (`xlsx@0.18.5`) Advisory**: The npm registry currently serves `0.18.5`, which has known upstream advisories for untrusted/malformed spreadsheets. DataLens mitigates risk by validating ZIP/OLE2 magic bytes before parsing, reading in `dense: true` mode, and using cached formula values without executing formulas. Track upgrading to an official patched SheetJS release or isolated alternative before handling untrusted public workbooks at scale.
- **Vitest Memory Note**: On Windows/mid-range machines, run Vitest with `--maxWorkers=2` to avoid parallel `jsdom` worker-fork startup OOM errors.

## Feature Status Matrix

| Feature | Status | Evidence |
| :--- | :--- | :--- |
| Strict TypeScript build & Vite 8 ES Worker bundle | `[VERIFIED]` | `tsc --noEmit` + `npm run build` |
| Web Worker protocol (`zod`, `Transferable ArrayBuffer`, cancellation) | `[VERIFIED]` | `tests/unit/dataEngineCore.test.ts` |
| CSV streaming parser (BOM, `;`/`,`/`\t` auto-detect, quoted multiline, ragged rows) | `[VERIFIED]` | `tests/unit/csvParser.test.ts` |
| Arabic UTF-8 & Windows-1256 fallback decoding | `[VERIFIED]` | `tests/unit/dataEngineCore.test.ts` |
| Excel parser (multi-sheet, merged cells, serial dates, cached formula values) | `[VERIFIED]` | `tests/unit/excelParser.test.ts` |
| Type inference (sentinels, currencies, accounting negatives, dates, mixed types) | `[VERIFIED]` | `tests/unit/columnInference.test.ts` |
| Welford descriptive stats & golden dataset verification (`1e-6` tolerance) | `[VERIFIED]` | `tests/unit/descriptive.test.ts`, `tests/unit/golden.test.ts` |
| Bilingual EN/AR key parity & RTL/LTR + Light/Dark theme shell | `[VERIFIED]` | `tests/unit/i18nParity.test.ts`, `tests/component/App.test.tsx` |
| Dashboard UI (dropzone, overrides, KPI cards, quality report, virtualized grid, CSV/JSON export) | `[VERIFIED]` | `tests/component/Dashboard.test.tsx` |
| Netlify SPA config & GitHub Actions CI | `[VERIFIED]` | `netlify.toml`, `.github/workflows/ci.yml` |
| True `ReadableStream` chunked CSV ingestion (>150 MB) | `[PLANNED]` | Phase 3 roadmap |
