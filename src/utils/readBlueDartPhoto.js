import { parseBlueDartNumber, parseBlueDartText, parseBlueDartAddress, blueDartOcrLines, blueDartReceiverArea, blueDartUnheadedArea, parseBlueDartUnheadedAddress, parseBlueDartContact } from './blueDart.mjs';
import { assessImageQuality } from './imageQuality';
import { correctPerspective } from './perspectiveCorrection';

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

async function imageBitmapFromFile(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return createImageBitmap(file);
  }
}

function makeVariant(source, kind) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.filter = kind === 'gray'
    ? 'grayscale(1) contrast(1.35)'
    : kind === 'shadow'
      ? 'grayscale(1) contrast(1.65) brightness(1.08)'
      : 'none';
  ctx.drawImage(source, 0, 0);
  if (kind === 'threshold') {
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const gray = (image.data[i] * 299 + image.data[i + 1] * 587 + image.data[i + 2] * 114) / 1000;
      const value = gray < 145 ? 0 : gray > 210 ? 255 : 128;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
    }
    ctx.putImageData(image, 0, 0);
  }
  return canvas;
}

function ocrScore(text) {
  const parsed = parseBlueDartText(text);
  let score = 0;
  if (parsed.number) score += 100;
  if (parseBlueDartAddress(text).recipientName) score += 20;
  if (parseBlueDartAddress(text).address) score += 20;
  if (parseBlueDartAddress(text).pincode) score += 20;
  return score;
}

function mergeOcrResults(results) {
  const numberCounts = new Map();
  const ranked = [...results].sort((a, b) => b.score - a.score || b.text.length - a.text.length);
  for (const result of results) {
    const number = parseBlueDartNumber(parseBlueDartText(result.text).number);
    if (number) numberCounts.set(number, (numberCounts.get(number) || 0) + 1);
  }
  const number = [...numberCounts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] || '';

  const best = ranked[0] || { text: '', data: {} };
  const parsed = parseBlueDartText(best.text);
  if (number) parsed.number = number;
  return { text: best.text, data: best.data, parsed };
}

export async function readBlueDartPhoto(file) {
  const { readBarcodes, worker } = await load();
  const image = await imageBitmapFromFile(file);
  try {
    const scale = Math.min(2, 2600 / Math.max(image.width, image.height));
    let canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'grayscale(1) contrast(1.3)';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    try {
      const corrected = await correctPerspective(canvas);
      if (corrected) canvas = corrected;
    } catch {
      // Keep the original normalized image if OpenCV cannot initialize or find a document contour.
    }
    const quality = assessImageQuality(canvas);
    const codes = await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ['Code128'], tryHarder: true }).catch(() => []);
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const ocrResults = [];
    for (const variant of [makeVariant(canvas, 'original'), makeVariant(canvas, 'gray'), makeVariant(canvas, 'shadow')]) {
      const recognized = await worker.recognize(variant, {}, { blocks: true });
      ocrResults.push({ text: recognized.data.text, data: recognized.data, score: ocrScore(recognized.data.text) });
    }
    const consensus = mergeOcrResults(ocrResults);
    const result = { data: consensus.data };
    const parsed = consensus.parsed;
    const candidates = [...new Set(codes.map((c) => parseBlueDartNumber(c.text)).filter(Boolean))];
    if (!parsed.number && candidates.length === 1) parsed.number = candidates[0];

    let receiver = parseBlueDartAddress(consensus.text);
    const lines = blueDartOcrLines(consensus.data);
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
    const contact = parseBlueDartContact(consensus.text);
    if (contact.contactName) receiver.contactName = contact.contactName;
    if (contact.recipientPhone) receiver.recipientPhone = contact.recipientPhone;
    return { ...parsed, pincode: '', ...receiver, quality };
  } finally { image.close(); }
}
