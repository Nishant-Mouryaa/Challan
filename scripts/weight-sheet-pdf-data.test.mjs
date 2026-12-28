import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { encodeWeightSheetPdfData, decodeWeightSheetPdfData } from '../src/utils/weightSheetPdfData.mjs';

test('saved sheet data survives a PDF metadata round trip', () => {
  const sheet = { location: 'Jaipur (Fedbank)', date: '2026-12-22', mode: 'enter', boxCount: 2,
    minCharge: 10, ratePerKg: 40, rows: [
      { actual: '24', l: '44', w: '27', h: '32' },
      { actual: '5.8', l: '36', w: '40', h: '' },
    ] };
  const pdf = new jsPDF();
  pdf.setProperties({ keywords: encodeWeightSheetPdfData(sheet) });
  const keywords = /\/Keywords \(([^)]*)\)/.exec(pdf.output())[1];
  const imported = decodeWeightSheetPdfData(keywords);
  assert.equal(imported.location, sheet.location);
  assert.equal(imported.rows.length, 2);
  assert.equal(imported.rows[0].actual, '24');
  assert.equal(imported.rows[1].h, '');
  assert.equal(imported.rate, 40);
});

test('blank sheets and invalid metadata do not expose or import hidden data', () => {
  assert.equal(encodeWeightSheetPdfData({ mode: 'pen', rows: [{ actual: 24 }] }), '');
  assert.equal(decodeWeightSheetPdfData('easyOpWeightSheetV1:invalid'), null);
  assert.equal(decodeWeightSheetPdfData('unrelated PDF'), null);
});
