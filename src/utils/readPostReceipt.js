import { parsePostReceipt, ocrLines } from './postReceipt.mjs';
import { parsePostNumber } from './indiaPost.mjs';
import { receiptArea } from './receiptArea.mjs';

let setup;
const load = () => {
  setup ||= (async () => {
    const [zxing, { createWorker }] = await Promise.all([import('zxing-wasm/reader'), import('tesseract.js')]);
    zxing.prepareZXingModule({ overrides: { locateFile: (file) => `/${file}` } });
    const worker = await createWorker('eng');
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    return { readBarcodes: zxing.readBarcodes, worker };
  })().catch((error) => { setup = null; throw error; });
  return setup;
};

function draw(image, x, y, width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.filter = 'grayscale(1) contrast(1.3)';
  context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// One photo of a whole receipt gives the tracking number and the printed details.
export async function readPostReceipt(file) {
  const { readBarcodes, worker } = await load();
  const image = await createImageBitmap(file);
  const scale = Math.min(2, 2400 / Math.max(image.width, image.height));
  const full = draw(image, 0, 0, image.width, image.height, scale);
  const [barcode] = await readBarcodes(
    full.getContext('2d').getImageData(0, 0, full.width, full.height),
    { formats: ['Code128'], tryHarder: true },
  );
  const number = parsePostNumber(barcode?.text);
  if (!number) return null;
  const area = receiptArea(barcode.position, full.width, full.height);
  const receipt = draw(full, area.x, area.y, area.width, area.height, 1600 / area.width);
  const { data } = await worker.recognize(receipt, {}, { blocks: true });
  return { number, ...parsePostReceipt(ocrLines(data)) };
}
