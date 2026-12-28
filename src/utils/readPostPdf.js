import { parsePostPdf } from './postPdf.mjs';

export async function readPostPdf(file) {
  const { getDocument, GlobalWorkerOptions, version } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs?v=' + encodeURIComponent(version);
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    let text = '';
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      text += `${items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('')}\n`;
    }
    return parsePostPdf(text);
  } finally {
    await task.destroy();
  }
}
