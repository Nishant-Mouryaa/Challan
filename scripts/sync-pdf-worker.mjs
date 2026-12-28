import { createRequire } from 'node:module';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const reader = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
const worker = require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
const readerSource = await readFile(reader, 'utf8');
const workerSource = await readFile(worker, 'utf8');
const readerVersion = /apiVersion:\s*["']([^"']+)["']/.exec(readerSource)?.[1];
const workerVersion = /pdfjsVersion\s*=\s*([\d.]+)/.exec(workerSource)?.[1];
if (!readerVersion || readerVersion !== workerVersion) {
  throw new Error('Installed PDF.js reader and worker versions differ. Reinstall pdfjs-dist.');
}
const destination = resolve('public/pdf.worker.min.mjs');
await mkdir(dirname(destination), { recursive: true });
await copyFile(worker, destination);
console.log('PDF.js worker synchronized to ' + readerVersion);
