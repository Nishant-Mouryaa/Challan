import { clampBoxCount, DEFAULT_MIN_CHARGEABLE, DEFAULT_RATE_PER_KG, MAX_BOXES_ONE_PAGE } from './weightSheet.js';
import { addWeightSheetTextLayer, encodeWeightSheetPdfData } from './weightSheetPdfData.mjs';

export function weightSheetPdfPages(sheet) {
  const boxCount = clampBoxCount(sheet.boxCount ?? sheet.rows?.length);
  if (!boxCount) throw new Error('This sheet has no boxes to download.');
  const rows = Array.from({ length: boxCount }, (_, i) => sheet.rows?.[i] || {});
  const legacyMinimum = Number(sheet.minCharge) === 35 && sheet.ratePerKg == null;
  const props = {
    date: sheet.date, location: sheet.location || '', boxCount,
    mode: sheet.mode === 'pen' ? 'pen' : 'enter',
    showVol: sheet.showVol ?? true, showCharge: sheet.showCharge ?? true,
    minCharge: legacyMinimum ? DEFAULT_MIN_CHARGEABLE : sheet.minCharge ?? DEFAULT_MIN_CHARGEABLE,
    ratePerKg: sheet.ratePerKg ?? DEFAULT_RATE_PER_KG,
  };
  const pages = [];
  for (let offset = 0; offset < boxCount; offset += MAX_BOXES_ONE_PAGE) {
    const pageRows = rows.slice(offset, offset + MAX_BOXES_ONE_PAGE);
    pages.push({ ...props, rows: pageRows, rowOffset: offset, totalsRows: rows,
      layoutBoxCount: pageRows.length, showTotals: offset + pageRows.length === boxCount });
  }
  return pages;
}

export async function downloadWeightSheetPdf(root, sheet) {
  const pages = Array.from(root?.querySelectorAll('[data-weight-pdf-page]') || []);
  if (!pages.length) throw new Error('The sheet preview is unavailable.');
  if (document.fonts?.ready) await document.fonts.ready;
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const [firstPage] = weightSheetPdfPages(sheet);
  const keywords = encodeWeightSheetPdfData({ ...firstPage, rows: firstPage.totalsRows });
  pdf.setProperties({ title: 'Shipment Weight & Dimensions', subject: 'Weight sheet', keywords });
  for (const [index, page] of pages.entries()) {
    const canvas = await html2canvas(page, {
      scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true,
      windowWidth: 1100, windowHeight: 1200, scrollX: 0, scrollY: 0,
      onclone: (_document, element) => {
        // Move only the cloned export container into view for reliable capture.
        const container = element.parentElement;
        Object.assign(container.style, { position: 'absolute', left: '0', top: '0' });
        for (const sibling of container.children) {
          if (sibling !== element) sibling.style.display = 'none';
        }
      },
    });
    if (!canvas.width || !canvas.height) throw new Error('The sheet preview could not be captured.');
    const scale = Math.min(194 / canvas.width, 281 / canvas.height);
    const width = canvas.width * scale;
    const height = canvas.height * scale;
    if (index) pdf.addPage();
    const x = (210 - width) / 2;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', x, 8, width, height, undefined, 'FAST');
    addWeightSheetTextLayer(pdf, page, x, 8, width, height);
  }
  const name = String(sheet.sheetNo || 'weight-sheet').replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(name + '.pdf');
}
