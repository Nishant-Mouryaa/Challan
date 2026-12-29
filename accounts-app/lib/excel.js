export async function downloadExcel(filename, header, rows) {
  const ExcelJS = (await import('exceljs')).default;
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Report');
  sheet.addRows([header, ...rows]);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => { c.width = 18; c.numFmt = '#,##0.00'; });
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}
