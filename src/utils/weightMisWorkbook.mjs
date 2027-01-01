import { calculateWeightMis, weightMisTotals } from './weightMis.mjs';

export function buildWeightMisWorkbook(ExcelJS, sheets) {
  const book = new ExcelJS.Workbook();
  book.creator = 'easyOp';
  const names = new Set(['summary']);
  const summary = book.addWorksheet('Summary');
  summary.columns = [
    { header: 'Sheet', key: 'sheet', width: 22 },
    { header: 'Location', key: 'location', width: 38 },
    { header: 'Client', key: 'client', width: 20 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Tracking', key: 'tracking', width: 22 },
    { header: 'No. of Boxes', key: 'boxes', width: 14 },
    { header: 'Total Amount (₹)', key: 'amount', width: 18 },
  ];
  summary.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summary.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9E1931' } };
  summary.getRow(1).alignment = { vertical: 'middle' };
  summary.getRow(1).height = 28;
  sheets.forEach((sheet, index) => {
    const total = weightMisTotals(sheet);
    const row = summary.addRow([
      'Shipment ' + (index + 1),
      sheet.location,
      sheet.client,
      sheet.date,
      sheet.tracking,
      sheet.rows.length,
      total.cost,
    ]);
    row.getCell(7).numFmt = '0.00';
  });
  const grandTotalRow = summary.addRow([
    'GRAND TOTAL',
    '',
    '',
    '',
    '',
    sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0),
    {
      formula: 'SUM(G2:G' + (sheets.length + 1) + ')',
      result: sheets.reduce((sum, sheet) => sum + weightMisTotals(sheet).cost, 0),
    },
  ]);
  grandTotalRow.font = { bold: true };
  grandTotalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  grandTotalRow.getCell(7).numFmt = '0.00';
  summary.getColumn(7).numFmt = '0.00';
  summary.views = [{ state: 'frozen', ySplit: 1 }];
  summary.autoFilter = { from: 'A1', to: 'G' + (sheets.length + 1) };

  for (const [index, sheet] of sheets.entries()) {
    const base = ((sheet.location || 'Shipment') + ' ' + (sheet.date || '')).replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 27) || 'Shipment';
    let name = base;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = base + ' ' + n;
    names.add(name.toLowerCase());
    const ws = book.addWorksheet(name || 'Shipment ' + (index + 1));
    ws.columns = [10, 20, 12, 12, 12, 20, 25, 18, 22, 52].map((width) => ({ width }));
    ws.mergeCells('A1:J1');
    ws.getCell('A1').value = 'SHIPMENT WEIGHT, DIMENSIONS & COST';
    ws.getRow(1).height = 30;
    ws.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9E1931' } };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).values = ['Location', sheet.location, '', 'Date', sheet.date, '', 'Boxes', sheet.rows.length, '', sheet.tracking ? 'Tracking No. ' + sheet.tracking : ''];
    ws.getRow(3).values = ['Volumetric divisor', Number(sheet.divisor), '', 'Minimum chargeable (kg)', Number(sheet.minimum), '', 'Rate (₹/kg)', Number(sheet.rate)];
    if (sheet.client) ws.getRow(4).values = ['Client', sheet.client];
    ws.getRow(5).values = ['Sr. No.', 'Actual Weight (kg)', 'L (cm)', 'W (cm)', 'H (cm)', 'Vol. Weight (kg)', 'Chargeable Weight (kg)', 'Rate (₹/kg)', 'Cost per Box (₹)', 'Notes / Verification'];
    ws.getRow(5).height = 32;
    ws.getRow(5).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF344054' } };
      cell.alignment = { vertical: 'middle', wrapText: true };
    });
    sheet.rows.forEach((row, i) => {
      const r = i + 6;
      const calc = calculateWeightMis(row, sheet);
      const val = (v) => v === '' || v == null ? null : Number(v);
      ws.getRow(r).values = [
        i + 1, val(row.actual), val(row.l), val(row.w), val(row.h),
        { formula: 'IF(COUNT(C' + r + ':E' + r + ')=3,' + (sheet.roundChargeable
          ? 'ROUND(C' + r + '*D' + r + '*E' + r + '/$B$3,2)'
          : 'C' + r + '*D' + r + '*E' + r + '/$B$3') + ',"")', result: calc.volume ?? '' },
        val(row.chargeable) ?? { formula: sheet.roundChargeable
          ? 'ROUNDUP(MAX(B' + r + ',F' + r + ',$E$3),0)'
          : 'MAX(B' + r + ',F' + r + ',$E$3)', result: calc.chargeable ?? '' },
        { formula: '$H$3', result: calc.rate ?? '' },
        { formula: 'G' + r + '*H' + r, result: calc.cost ?? '' },
        [row.notes, calc.volume === null ? 'Dimensions incomplete; volume excluded' : ''].filter(Boolean).join(' | '),
      ];
      for (const col of [2, 6, 7, 8, 9]) ws.getCell(r, col).numFmt = '0.00';
    });
    const end = sheet.rows.length + 5;
    const total = ws.getRow(end + 1);
    const t = weightMisTotals(sheet);
    total.values = ['TOTAL', { formula: 'SUM(B6:B' + end + ')', result: t.actual }, null, null, null,
      { formula: 'SUM(F6:F' + end + ')', result: t.volume },
      { formula: 'SUM(G6:G' + end + ')', result: t.chargeable }, null,
      { formula: 'SUM(I6:I' + end + ')', result: t.cost }];
    total.font = { bold: true };
    for (const col of [2, 6, 7, 9]) total.getCell(col).numFmt = '0.00';
    ws.views = [{ state: 'frozen', ySplit: 5 }];
  }
  return book;
}
