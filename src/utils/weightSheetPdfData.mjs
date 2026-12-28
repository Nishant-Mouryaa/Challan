import { computeRow, VOLUMETRIC_DIVISOR } from './weightSheet.js';

const PREFIX = 'easyOpWeightSheetV1:';

// Add a searchable text layer over the rendered sheet. The image remains the
// visible page, so fonts and the print layout are preserved.
export function addWeightSheetTextLayer(pdf, page, imageX, imageY, imageWidth, imageHeight) {
  const bounds = page.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const sx = imageWidth / bounds.width;
  const sy = imageHeight / bounds.height;
  const elements = page.querySelectorAll('[data-weight-pdf-text], th, td');
  pdf.setFont('helvetica', 'normal');
  for (const element of elements) {
    const text = (element.textContent || '').replace(/₹/g, 'Rs. ').normalize('NFKD')
      .replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const centered = /^(TD|TH|DIV)$/.test(element.tagName);
    const x = imageX + (rect.left - bounds.left + (centered ? rect.width / 2 : 0)) * sx;
    const y = imageY + (rect.top - bounds.top + rect.height / 2) * sy;
    let size = Math.min(12, Math.max(3, rect.height * sy * 72 / 25.4 * 0.65));
    pdf.setFontSize(size);
    const maxWidth = rect.width * sx * 0.92;
    const measured = pdf.getTextWidth(text);
    if (measured > maxWidth) { size *= maxWidth / measured; pdf.setFontSize(size); }
    pdf.text(text, x, y, { align: centered ? 'center' : 'left', baseline: 'middle', renderingMode: 'invisible' });
  }
}

// Store the printable sheet data in the PDF so MIS import does not depend on OCR.
export function encodeWeightSheetPdfData(sheet) {
  if (sheet.mode === 'pen') return '';
  const rows = (sheet.rows || []).slice(0, Math.min(100, Number(sheet.boxCount) || 0)).map((r) => ({
    actual: r.actual ?? '', l: r.l ?? '', w: r.w ?? '', h: r.h ?? '',
    chargeable: computeRow(r, sheet.minCharge).chargeable ?? '', notes: '',
  }));
  if (!rows.length) return '';
  const data = {
    location: String(sheet.location || '').slice(0, 200), date: sheet.date,
    client: /\(([^)]+)\)/.exec(sheet.location || '')?.[1] || '',
    tracking: '', divisor: VOLUMETRIC_DIVISOR, minimum: sheet.minCharge ?? 10,
    rate: sheet.ratePerKg ?? 35, expectedBoxes: Number(sheet.boxCount), rows,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return PREFIX + btoa(binary);
}

export function decodeWeightSheetPdfData(keywords) {
  if (typeof keywords !== 'string' || !keywords.startsWith(PREFIX) || keywords.length > 100000) return null;
  try {
    const bytes = Uint8Array.from(atob(keywords.slice(PREFIX.length)), (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length > 100 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.date || '') || typeof data.location !== 'string') return null;
    const numeric = (v) => v === '' || v == null || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1000000);
    if (![data.divisor, data.minimum, data.rate].every(numeric) || Number(data.divisor) <= 0 ||
      !data.rows.every((r) => r && ['actual', 'l', 'w', 'h', 'chargeable'].every((k) => numeric(r[k])))) return null;
    return { ...data, rows: data.rows.map((r, i) => ({ ...r, serial: i + 1 })), warnings: [] };
  } catch { return null; }
}
