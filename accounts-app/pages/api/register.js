import { all, workspace } from '../../lib/server';
import { supplyClass } from '../../lib/gst.mjs';

const TAX = 'taxable_value,cgst,sgst,igst,round_off,total,gst_rate,supply_type,status';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  try {
    const ctx = await workspace(req, res);
    if (!ctx) return;
    const { month } = req.query;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Choose a month.' });
    const [y, m] = month.split('-').map(Number);
    const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    const inMonth = (table, cols, col) => all(() => ctx.own(table, cols)().gte(col, `${month}-01`).lt(col, next));

    const [invoices, bills, notes] = await Promise.all([
      inMonth('mis_invoices', `id,invoice_no,invoice_date,bill_to,${TAX}`, 'invoice_date'),
      inMonth('mis_walkin_bills', `id,doc_type,bill_no,bill_date,party,${TAX}`, 'bill_date'),
      all(() => ctx.own('mis_account_entries', 'id,transaction_type,entry_date,document_no,amount,taxable,cgst,sgst,igst,account_name,invoice_id')()
        .eq('account_type', 'customer').in('transaction_type', ['credit_note', 'debit_note']).gte('entry_date', `${month}-01`).lt('entry_date', next)),
    ]);
    const ids = [...new Set(notes.map((n) => n.invoice_id).filter(Boolean))];
    const originals = ids.length ? await all(() => ctx.own('mis_invoices', 'id,invoice_no,invoice_date,bill_to,gst_rate,supply_type,total')().in('id', ids)) : [];

    const sale = (type, no, date, p = {}, r) => {
      const live = r.status === 'issued';
      const v = (k) => (live ? Number(r[k]) : 0);
      return { type, no, date, customer: p.name || '', gstin: p.gstin || '', state: p.state || '', supply: supplyClass(p.gstin, r.supply_type, Number(r.total)),
        original: '', originalDate: '', rate: Number(r.gst_rate), taxable: v('taxable_value'), cgst: v('cgst'), sgst: v('sgst'), igst: v('igst'), roundOff: v('round_off'), total: v('total'),
        remark: live ? '' : 'Cancelled' };
    };
    const rows = [
      ...invoices.map((i) => sale('Invoice', i.invoice_no, i.invoice_date, i.bill_to, i)),
      ...bills.map((b) => sale(b.doc_type === 'cash_memo' ? 'Cash memo (no GST)' : 'Walk-in invoice', b.bill_no, b.bill_date, b.party, b)),
      ...notes.map((n) => {
        const o = originals.find((i) => i.id === n.invoice_id);
        const sign = n.transaction_type === 'credit_note' ? -1 : 1;
        const v = (x) => sign * Number(x || 0);
        return { type: sign < 0 ? 'Credit note' : 'Debit note', no: n.document_no, date: n.entry_date, customer: n.account_name,
          gstin: o?.bill_to?.gstin || '', state: o?.bill_to?.state || '', supply: o ? supplyClass(o.bill_to?.gstin, o.supply_type, Number(o.total)) : '',
          original: o?.invoice_no || '', originalDate: o?.invoice_date || '', rate: o ? Number(o.gst_rate) : '', taxable: v(n.taxable), cgst: v(n.cgst), sgst: v(n.sgst), igst: v(n.igst), roundOff: 0, total: v(n.amount),
          remark: o ? '' : 'No GST details: check with CA' };
      }),
    ].sort((a, b) => a.date.localeCompare(b.date) || String(a.no).localeCompare(String(b.no)));
    res.json({ rows });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not load the register.' });
  }
}
