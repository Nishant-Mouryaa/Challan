import { parseWeightPdfPage } from './weightMis.mjs';
import { decodeWeightSheetPdfData } from './weightSheetPdfData.mjs';

// Text PDFs use their embedded text. Scanned pages are rendered for OCR.
export async function readWeightMisPdf(file, onProgress = () => {}) {
  if (file.size > 25 * 1024 * 1024) throw new Error('PDF must be 25 MB or smaller.');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs?v=' + encodeURIComponent(pdfjs.version);
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  let ocr;
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 100) throw new Error('Upload up to 100 pages at a time.');
    // Saved-sheet downloads contain the original structured data, including
    // all boxes across pages. Older PDFs continue through text extraction/OCR.
    const metadata = await pdf.getMetadata().catch(() => null);
    const embedded = decodeWeightSheetPdfData(metadata?.info?.Keywords);
    if (embedded) return [{ ...embedded, source: file.name, page: 1 }];
    const sheets = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      onProgress('Reading page ' + n + ' of ' + pdf.numPages);
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.filter((i) => i.str?.trim()).map((i) => {
        const [x, y] = viewport.convertToViewportPoint(i.transform[4], i.transform[5]);
        return { text: i.str, x, y, width: i.width };
      });
      let sheet = parseWeightPdfPage(items, viewport.width);
      if (!sheet.rows.length) {
        onProgress('Reading scanned page ' + n + ' of ' + pdf.numPages);
        if (!ocr) {
          const { createWorker } = await import('tesseract.js');
          ocr = await createWorker('eng');
          await ocr.setParameters({ tessedit_pageseg_mode: '11' });
        }
        const scale = Math.min(3.5, 4000 / Math.max(viewport.width, viewport.height));
        const large = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(large.width);
        canvas.height = Math.ceil(large.height);
        await page.render({ canvasContext: canvas.getContext('2d'), canvas, viewport: large }).promise;
        const { data } = await ocr.recognize(canvas, {}, { blocks: true });
        const words = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) =>
          p.lines.flatMap((l) => l.words))).map((w) => ({
          text: w.text, x: w.bbox.x0 / scale, y: w.bbox.y1 / scale,
          width: (w.bbox.x1 - w.bbox.x0) / scale,
        }));
        sheet = parseWeightPdfPage(words, viewport.width);
      }
      sheets.push({ ...sheet, source: file.name, page: n });
    }
    return sheets;
  } finally {
    if (ocr) await ocr.terminate();
    await task.destroy();
  }
}
