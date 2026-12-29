import { all, workspace } from '../../lib/server';
import { noteTax, creditNoteDeadline } from '../../lib/gst.mjs';

export default async function handler(req, res) {
  try {
    const ctx = await workspace(req, res);
    if (!ctx) return;
    const { db, ws, own } = ctx;

    if (req.method === 'POST') {
      const { clientId, type, date, amount, reference = '' } = req.body || {};
      let value = Math.round(Number(amount) * 100) / 100;
      if (!['payment', 'tds', 'credit_note', 'debit_note', 'opening_balance'].includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(value > 0 && value <= 1e8))
        return res.status(400).json({ error: 'Check the type, date and amount.' });
      const { data: client } = await own('mis_clients', 'id,name')().eq('id', clientId).maybeSingle();
      if (!client) return res.status(404).json({ error: 'Choose a customer.' });
      let gst = {};
      if (type === 'credit_note' || type === 'debit_note') {
        const { data: inv } = await own('mis_invoices', 'id,invoice_date,taxable_value,gst_rate,supply_type')().eq('id', req.body.invoiceId).eq('client_id', client.id).eq('status', 'issued').maybeSingle();
        if (!inv) return res.status(400).json({ error: 'Choose the original invoice.' });
        if (date < inv.invoice_date) return res.status(400).json({ error: 'A note cannot be dated before its invoice.' });
        if (type === 'credit_note') {
          if (date > creditNoteDeadline(inv.invoice_date)) return res.status(400).json({ error: 'Too late to reduce GST on this invoice. Ask your CA.' });
          const { data: earlier, error: e } = await own('mis_account_entries', 'taxable')().eq('invoice_id', inv.id).eq('transaction_type', 'credit_note');
          if (e) throw e;
          if (earlier.reduce((s, n) => s + Number(n.taxable), value) > Number(inv.taxable_value) + 0.005) return res.status(400).json({ error: 'Credit notes would exceed the invoice value.' });
        }
        const { amount: total, ...tax } = noteTax(value, Number(inv.gst_rate), inv.supply_type);
        value = total;
        gst = { invoice_id: inv.id, ...tax };
      }
      const { error } = await db.from('mis_account_entries').insert({ ...gst, workspace_id: ws, account_type: 'customer', client_id: client.id, account_name: client.name, transaction_type: type, entry_date: date, amount: value, reference: String(reference).slice(0, 120) });
      if (error) throw error;
      return res.status(201).json({ ok: true });
    }
    if (req.method !== 'GET') return res.status(405).end();

    const [clients, invoices, entries] = await Promise.all([
      all(own('mis_clients', 'id,name')),
      all(() => own('mis_invoices', 'id,client_id,invoice_no,invoice_date,total')().eq('status', 'issued')),
      all(() => own('mis_account_entries', 'id,client_id,transaction_type,entry_date,amount,reference,document_no')().eq('account_type', 'customer')),
    ]);
    res.json({
      clients: clients.sort((a, b) => a.name.localeCompare(b.name)),
      rows: [
        ...invoices.map((i) => ({ id: i.id, clientId: i.client_id, type: 'invoice', date: i.invoice_date, amount: i.total, ref: i.invoice_no })),
        ...entries.map((e) => ({ clientId: e.client_id, type: e.transaction_type, date: e.entry_date, amount: e.amount, ref: e.document_no || e.reference })),
      ],
    });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not load or save. Check the server setup.' });
  }
}
