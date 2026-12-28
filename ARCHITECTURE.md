# DataLens Architecture

DataLens is a local-first, zero-upload browser application for analyzing and processing CSV, TSV, and Excel (`.xlsx` / `.xls`) files. All parsing, validation, and statistical computation execute inside dedicated Web Workers so the main UI thread stays responsive on mid-range hardware.

## 1. Guiding Principles

1. **Off-Thread First**: No file parsing, column type inference, or statistical aggregation runs on the main thread.
2. **Zero-Crash Reliability**: Strict runtime validation (`zod` + typed guards), explicit file-size ceilings, cancellation support, and worker error recovery prevent tab freezes and unhandled crashes.
3. **Verified Mathematical Accuracy**: Pure, DOM-free calculation modules use numerically stable algorithms (e.g., Welford's online algorithm for mean/sample variance, Type-7 linear interpolation for quantiles) backed by automated unit tests.
4. **Local-First Privacy**: Files stay entirely inside browser memory. No external servers receive user datasets.
5. **Bilingual & Theme-Ready**: Arabic (`ar`, RTL) and English (`en`, LTR) are first-class citizens using CSS logical properties and compile-time dictionary parity. Light and Dark themes share a refined navy blue and warm cream/beige analytical palette.

---

## 2. Folder Structure

```text
DataLens/
├── index.html                    # Pre-paint theme/direction bootstrap
├── netlify.toml                  # SPA redirects, security headers, immutable asset caching
├── tsconfig.json                 # Strict TypeScript config (noUncheckedIndexedAccess, strict)
├── vite.config.ts                # Vite bundler, ES Web Worker output, manual chunks
├── vitest.config.ts              # Vitest + jsdom + v8 coverage configuration
├── ARCHITECTURE.md               # This document
├── src/
│   ├── main.tsx                  # React root mount
│   ├── App.tsx                   # Top-level providers & shell
│   ├── index.css                 # Navy & warm cream/beige CSS tokens (light/dark)
│   ├── types/                    # Shared dataset contracts & structured error codes
│   ├── i18n/                     # EN (LTR) / AR (RTL) dictionaries, provider, Intl helpers
│   ├── theme/                    # Light / dark ThemeProvider with localStorage persistence
│   ├── validators/               # File validation & deterministic column type inference
│   ├── parsers/                  # Pure CSV (PapaParse) and Excel (SheetJS) adapters
│   ├── engine/                   # Pure statistical & profiling engine (Welford stats)
│   │   └── stats/                # Descriptive stats & per-column profiler
│   ├── workers/                  # Web Worker protocol, worker entry, & main-thread client
│   ├── hooks/                    # Lifecycle hooks (e.g., useDataEngine with auto-disposal)
│   └── components/
│       ├── ui/                   # Design-system primitives (Button, etc.)
│       ├── layout/               # AppHeader, WorkspaceShell
│       └── grid/                 # Reserved for @tanstack/react-virtual data grid
└── tests/
    ├── setup.ts                  # Testing Library cleanup & DOM reset
    ├── unit/                     # Pure logic, math accuracy, parser, validator, i18n parity
    └── component/                # UI behavior, RTL/LTR switching, theme toggling
```

---

## 3. Data Flow

```mermaid
flowchart LR
  User["User selects CSV / Excel File"] --> Main["Main Thread (React UI)"]
  Main --> Read["file.arrayBuffer()"]
  Read -->|"Transferable ArrayBuffer (zero-copy)"| Worker["Web Worker (dataEngine.worker.ts)"]
  Worker --> Validate["validators/fileValidator.ts"]
  Validate --> Parse["parsers/ (PapaParse / SheetJS)"]
  Parse --> Profile["engine/stats/ (Welford + profiler)"]
  Profile -->|"PROGRESS / PARSE_RESULT (bounded preview)"| Main
  Main --> Grid["Virtualized Grid (@tanstack/react-virtual)"]
```

- **Protocol**: `src/workers/protocol.ts` defines a strict discriminated union validated with `zod` inside the worker.
- **Progress Reporting**: Long-running parses emit throttled `PROGRESS` events (`reading` -> `parsing` -> `profiling`) without blocking input events.
- **Error Handling**: All expected failures throw `AppError` with a localized `AppErrorCode` mapped in `src/i18n/{en,ar}.ts`.

---

## 4. Memory-Management Strategy (Mid-Range Devices)

Mid-range laptops and mobile devices typically enforce tight per-tab JavaScript heap limits. DataLens uses five layered safeguards:

1. **Zero-Copy Transfers**: `DataEngineClient.parseFile()` transfers `ArrayBuffer` ownership (`worker.postMessage(message, [buffer])`) so the browser does not duplicate raw file bytes across threads.
2. **Bounded File Ceiling**: `MAX_FILE_SIZE_BYTES` defaults to `150 MB` (`src/validators/fileValidator.ts`) to fail gracefully with `FILE_TOO_LARGE` instead of triggering an OOM tab crash.
3. **Dense SheetJS Mode**: Excel parsing passes `dense: true` to `XLSX.read()` to store cell arrays compactly instead of sparse string-keyed objects.
4. **Preview Windowing & Virtualization**: Only a bounded row slice (`previewRowLimit`, default `200` in Phase 1; paginated worker chunks in Phase 2) is returned to the main thread for rendering. The grid renders only visible viewport rows and columns via `@tanstack/react-virtual`.
5. **Deterministic Disposal**: `useDataEngine()` terminates the Web Worker on component unmount and rejects any pending promises with `TASK_CANCELLED`, immediately freeing worker heap memory.

> **Upgrade Path for Very Large Files**: In Phase 2, numeric columns can be stored in `Float64Array` / `Int32Array` columnar buffers inside the worker, and CSV files can be streamed via `ReadableStream` + chunked PapaParse `step` callbacks so raw text never lives wholly in memory.

---

## 5. Library Decisions

| Concern | Choice | Why |
| :--- | :--- | :--- |
| **CSV Parsing** | `papaparse` | Battle-tested RFC 4180 handling, quoted fields, BOM stripping, Arabic UTF-8 support, and streaming-capable API. |
| **Excel Parsing** | `xlsx` (SheetJS) | Broad `.xlsx`/`.xls` support with `dense: true` mode for lower RAM overhead. *(Note: npm currently serves `0.18.5`; track SheetJS security advisories and evaluate upgrading to the official SheetJS tarball or an isolated parser alternative before enabling untrusted macro/complex workbooks in production.)* |
| **Virtualization & Table State** | `@tanstack/react-virtual` + `@tanstack/react-table` | Headless, tiny footprint, 60fps scrolling for large datasets, full RTL compatibility. |
| **Runtime Validation** | `zod` | Minimal schema validator for worker message boundaries so malformed payloads can never crash the worker. |
| **Worker Messaging** | Native typed protocol (no Comlink) | Zero extra bundle weight, explicit `Transferable` buffer control, native cancellation queues, and simpler unit testing. |
| **Icons** | `lucide-react` | Tree-shakeable, crisp geometric icons. |
| **Testing** | `vitest` + `@vitest/coverage-v8` + `@testing-library/react` | Fast native Vite integration, TypeScript support, and v8 coverage reporting. |

---

## 6. Testing & QA Policy

No feature may be marked **complete** until:

1. **Type Safety Passes**: `npm run typecheck` (`tsc --noEmit`) completes with **zero errors and zero warnings** under strict compiler settings (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`).
2. **Automated Tests Pass**: `npm run test` executes cleanly covering:
   - **Mathematical accuracy**: Welford stability on shifted large numbers, quantiles, missing/NaN/Infinity handling, single-element arrays.
   - **Parser edge cases**: UTF-8 BOM, CRLF line endings, quoted commas, duplicate/empty headers, Arabic UTF-8 text, row caps.
   - **Validation guards**: empty files, oversized files, unsupported formats.
   - **Bilingual parity**: `en` and `ar` dictionaries must share identical key sets and non-empty strings.
   - **UI smoke tests**: default LTR English render, dynamic RTL Arabic toggle, Light/Dark theme toggle.
3. **Production Build Succeeds**: `npm run build` compiles with zero errors and emits clean ES Worker and split vendor chunks for Netlify deployment.

Run all checks in one command:

```bash
npm run check
```

---

## 7. Deployment (Netlify via GitHub)

`netlify.toml` configures:
- Build command: `npm run build`
- Publish directory: `dist`
- Node version: `22`
- SPA fallback redirect (`/* -> /index.html` with `200`)
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`)
- Immutable caching for hashed assets under `/assets/*`
