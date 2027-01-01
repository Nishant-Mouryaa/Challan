import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { parseWeightPdfPage, calculateWeightMis, validateWeightMisReport, weightMisTotals } from '../src/utils/weightMis.mjs';
import { buildWeightMisWorkbook } from '../src/utils/weightMisWorkbook.mjs';

function sampleItems() {
  const item = (text, x, y, width) => ({ text, x, y, width });
  const items = [
    item('Location -', 9, 69, 48), item('Jaipur (Fedbank) - 302001', 61, 69, 130),
    item('No. of Boxes -', 413, 69, 70), item('5', 486, 69, 6),
    item('Date -', 509, 69, 30), item('22-12-26', 542, 69, 44),
    item('Sr. No.', 17, 118, 33), item('Actual Weight (kg)', 86, 118, 92),
    item('L (cm)', 249, 118, 31), item('W (cm)', 379, 118, 35), item('H (cm)', 512, 118, 33),
    item('Total actual (kg) -', 228, 271, 90), item('125.70', 446, 271, 34),
  ];
  [[24,44,27,32],[24,44,27,32],[5.8,36,40,25],[17.9,33,47,30],[54,37,43,'']].forEach((r,i) => {
    const y = 143 + i * 25;
    [i+1,...r].forEach((v,j) => { if (v !== '') items.push(item(String(v), [31,126,258,390,522][j], y, 12)); });
  });
  return items;
}

test('extracts the sample PDF layout and preserves missing dimensions', () => {
  const sheet = parseWeightPdfPage(sampleItems(), 595);
  assert.equal(sheet.location, 'Jaipur (Fedbank) - 302001');
  assert.equal(sheet.date, '2026-12-22');
  assert.equal(sheet.client, 'Fedbank');
  assert.equal(sheet.rows.length, 5);
  assert.equal(sheet.rows[4].h, '');
  assert.ok(Math.abs(weightMisTotals(sheet).actual - 125.7) < 0.000001);
  assert.equal(calculateWeightMis(sheet.rows[4], sheet).volume, null);
});

test('uses workbook formulas and permits chargeable overrides', async () => {
  const sheet = parseWeightPdfPage(sampleItems(), 595);
  sheet.rows[0].chargeable = 25;
  const report = validateWeightMisReport({ title: 'Fedbank', sheets: [sheet] });
  const book = buildWeightMisWorkbook(ExcelJS, report.sheets);
  const summary = book.worksheets[0];
  assert.equal(summary.name, 'Summary');
  assert.equal(summary.getCell('A2').value, 'Shipment 1');
  assert.equal(summary.getCell('B2').value, 'Jaipur (Fedbank) - 302001');
  assert.equal(summary.getCell('F2').value, 5);
  assert.equal(summary.getCell('G2').value, 5236);
  assert.equal(summary.getCell('A3').value, 'GRAND TOTAL');
  assert.equal(summary.getCell('F3').value, 5);
  assert.match(summary.getCell('G3').formula, /SUM\(G2:G2\)/);
  assert.equal(summary.getCell('G3').result, 5236);
  const ws = book.worksheets[1];
  assert.equal(ws.getCell('G6').value, 25);
  assert.match(ws.getCell('F6').formula, /C6\*D6\*E6/);
  assert.equal(ws.getCell('I6').result, 1000);
  const copy = new ExcelJS.Workbook();
  await copy.xlsx.load(await book.xlsx.writeBuffer());
  assert.equal(copy.worksheets[1].getCell('B10').value, 54);
});

test('rejects invalid settings and missing actual weights', () => {
  const sheet = parseWeightPdfPage(sampleItems(), 595);
  assert.throws(() => validateWeightMisReport({ sheets: [{ ...sheet, divisor: 0 }] }));
  assert.throws(() => validateWeightMisReport({ sheets: [{ ...sheet, rows: [{ actual: '' }] }] }));
});

test('saves incomplete drafts and exports weights without optional location or date', () => {
  const sheet = { location: '', date: '', divisor: 4750, minimum: 10, rate: 40,
    rows: [{ actual: '', l: '', w: '', h: '' }] };
  const draft = validateWeightMisReport({ sheets: [sheet] }, { draft: true });
  assert.equal(draft.sheets[0].rows[0].actual, '');
  assert.throws(() => validateWeightMisReport(draft, { allowMissingMetadata: true }), /actual weight/);
  sheet.rows[0].actual = 5;
  assert.equal(validateWeightMisReport({ sheets: [sheet] }, { allowMissingMetadata: true }).sheets[0].rows[0].actual, 5);
});
