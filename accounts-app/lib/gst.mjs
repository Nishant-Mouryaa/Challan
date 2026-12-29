const paise = (n) => Math.round(Number(n || 0) * 100);

// Tax on a note follows the original invoice: same rate, same intra/inter split.
export function noteTax(taxable, rate, supplyType) {
  const base = paise(taxable);
  const inter = supplyType === 'inter';
  const half = inter ? 0 : Math.round((base * rate) / 200);
  const igst = inter ? Math.round((base * rate) / 100) : 0;
  return { taxable: base / 100, cgst: half / 100, sgst: half / 100, igst: igst / 100, amount: (base + 2 * half + igst) / 100 };
}

// Last date a credit note can still reduce GST: 30 November after the invoice's financial year.
export function creditNoteDeadline(invoiceDate) {
  const [y, m] = invoiceDate.split('-').map(Number);
  return `${m >= 4 ? y + 1 : y}-11-30`;
}

export function supplyClass(gstin, supplyType, total) {
  if (gstin) return 'B2B';
  return supplyType === 'inter' && total > 100000 ? 'B2C large' : 'B2C small';
}
