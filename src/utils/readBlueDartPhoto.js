import { parseBlueDartNumber, parseBlueDartText, parseBlueDartAddress, blueDartOcrLines, blueDartReceiverArea, blueDartUnheadedArea, parseBlueDartUnheadedAddress, parseBlueDartContact } from './blueDart.mjs';

let setup;
const load = () => {
  setup ||= (async () => {
    const [zxing, { createWorker }] = await Promise.all([import('zxing-wasm/reader'), import('tesseract.js')]);
    zxing.prepareZXingModule({ overrides: { locateFile: (file) => `/${file}` } });
    const worker = await createWorker('eng');
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    return { readBarcodes: zxing.readBarcodes, worker };
  })().catch((error) => { setup = null; throw error; });
  return setup;
};

export async function readBlueDartPhoto(file) {
  const { readBarcodes, worker } = await load();
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(2, 2600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'grayscale(1) contrast(1.3)';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const [codes, result] = await Promise.all([
      readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ['Code128'], tryHarder: true }).catch(() => []),
      worker.recognize(canvas, {}, { blocks: true }),
    ]);
    const parsed = parseBlueDartText(result.data.text);
    const candidates = [...new Set(codes.map((c) => parseBlueDartNumber(c.text)).filter(Boolean))];
    if (!parsed.number && candidates.length === 1) parsed.number = candidates[0];

    let receiver = parseBlueDartAddress(result.data.text);
    const lines = blueDartOcrLines(result.data);
    const headedArea = blueDartReceiverArea(lines, canvas.width, canvas.height);
    const area = headedArea || blueDartUnheadedArea(lines, canvas.width, canvas.height);
    if (area) {
      const crop = document.createElement('canvas');
      const zoom = Math.min(2, 2200 / Math.max(area.width, area.height));
      crop.width = Math.round(area.width * zoom);
      crop.height = Math.round(area.height * zoom);
      crop.getContext('2d').drawImage(canvas, area.x, area.y, area.width, area.height, 0, 0, crop.width, crop.height);
      try {
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const cropped = await worker.recognize(crop);
        const isolated = headedArea
          ? parseBlueDartAddress('To,\n' + cropped.data.text.replace(/^\s*(?:shipping address|ship to|deliver to|to)\b[ ,:.;-]*\s*/i, ''))
          : parseBlueDartUnheadedAddress(cropped.data.text);
        if (isolated.recipientName) receiver = { ...receiver, ...Object.fromEntries(
          Object.entries(isolated).filter(([, value]) => Boolean(value))
        ) };
      } finally {
        await worker.setParameters({ tessedit_pageseg_mode: '11' });
      }
    }
    // Contact stickers and handwritten names may sit outside the shipping block.
    const contact = parseBlueDartContact(result.data.text);
    if (contact.contactName) receiver.contactName = contact.contactName;
    if (contact.recipientPhone) receiver.recipientPhone = contact.recipientPhone;
    return { ...parsed, pincode: '', ...receiver };
  } finally { image.close(); }
}
