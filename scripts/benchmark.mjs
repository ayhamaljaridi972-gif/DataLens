import { performance } from 'node:perf_hooks';
import Papa from 'papaparse';

const ROW_COUNT = Number(process.argv[2] ?? 50_000);

function generateCsv(rows) {
  const lines = new Array(rows + 1);
  lines[0] = 'id,amount,score,city';
  for (let i = 1; i <= rows; i += 1) {
    lines[i] = `${i},${(i * 1.25).toFixed(2)},${(i % 100) + 0.5},${i % 2 === 0 ? 'Riyadh' : 'Cairo'}`;
  }
  return lines.join('\n');
}

function mb(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2);
}

console.log(`DataLens benchmark — ${ROW_COUNT.toLocaleString()} rows`);
console.log(`Note: run Vitest with --maxWorkers=2 on mid-range/Windows hosts.\n`);

const csv = generateCsv(ROW_COUNT);
const beforeHeap = process.memoryUsage().heapUsed;
const t0 = performance.now();

let parsedRows = [];
Papa.parse(csv, {
  delimiter: ',',
  skipEmptyLines: 'greedy',
  dynamicTyping: false,
  step: (res) => {
    parsedRows.push(res.data);
  },
});

const parseMs = performance.now() - t0;
const peakHeap = process.memoryUsage().heapUsed;

// Reset references to verify release eligibility
parsedRows = [];
if (global.gc) {
  global.gc();
}
const afterResetHeap = process.memoryUsage().heapUsed;

console.log(`Payload size      : ${mb(Buffer.byteLength(csv, 'utf8'))} MB`);
console.log(`Parse duration    : ${parseMs.toFixed(1)} ms`);
console.log(`Heap before parse : ${mb(beforeHeap)} MB`);
console.log(`Heap after parse  : ${mb(peakHeap)} MB`);
console.log(`Heap after reset  : ${mb(afterResetHeap)} MB`);
