import test from 'node:test';
import assert from 'node:assert/strict';
import { weightSheetPdfPages } from '../src/utils/weightSheetPdf.js';
import { MAX_BOXES_ONE_PAGE } from '../src/utils/weightSheet.js';

test('keeps all boxes, numbering and totals across PDF pages', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ actual: String(i + 1) }));
  const pages = weightSheetPdfPages({ boxCount: 100, rows, mode: 'enter', minCharge: 10, ratePerKg: 40 });
  assert.equal(pages.length, Math.ceil(100 / MAX_BOXES_ONE_PAGE));
  assert.equal(pages.flatMap((p) => p.rows).length, 100);
  assert.equal(pages[1].rowOffset, MAX_BOXES_ONE_PAGE);
  assert.equal(pages[0].showTotals, false);
  assert.equal(pages.at(-1).showTotals, true);
  assert.equal(pages.at(-1).totalsRows.length, 100);
});

test('preserves blank mode, column settings and legacy defaults', () => {
  const [page] = weightSheetPdfPages({ boxCount: 2, mode: 'pen', showVol: false, showCharge: false, minCharge: 35 });
  assert.equal(page.mode, 'pen');
  assert.equal(page.showVol, false);
  assert.equal(page.showCharge, false);
  assert.equal(page.minCharge, 10);
  assert.equal(page.rows.length, 2);
  assert.throws(() => weightSheetPdfPages({ boxCount: 0 }));
});
