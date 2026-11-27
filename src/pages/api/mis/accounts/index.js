import {
  apiError,
  isUuid,
  optionalDate,
  requireObject,
  requiredText,
  withMisWorkspace,
} from '../../../../lib/misApi';

const PAGE_SIZE = 1000;
const MAX_ROWS = 10000;

async function fetchAll(query) {
  const rows = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;

    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
    if (rows.length >= MAX_ROWS) {
      throw apiError(400, 'There are too many accounting records to load at once.');
    }
  }
}

function boundedText(value, label, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw apiError(400, `${label} must be text.`);

  const text = value.normalize('NFKC').trim();
  if (text.length > maxLength) {
    throw apiError(400, `${label} must not exceed ${maxLength} characters.`);
  }

  return text;
}

function toEntry(row) {
  return {
    id: row.id,
    accountType: row.account_type,
    clientId: row.client_id,
    accountName: row.account_name,
    transactionType: row.transaction_type,
    date: row.entry_date,
    documentNo: row.document_no,
    amount: Number(row.amount),
    paymentMethod: row.payment_method,
    reference: row.reference,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      const [clients, entries, invoices] = await Promise.all([
        supabase
          .from('mis_clients')
          .select('id, name')
          .eq('workspace_id', workspaceId)
          .order('name', { ascending: true })
          .limit(1000),
        fetchAll(
          supabase
            .from('mis_account_entries')
            .select('id, account_type, client_id, account_name, transaction_type, entry_date, document_no, amount, payment_method, reference, notes, created_at')
            .eq('workspace_id', workspaceId)
            .order('entry_date', { ascending: true })
            .order('created_at', { ascending: true })
        ),
        fetchAll(
          supabase
            .from('mis_invoices')
            .select('id, client_id, invoice_no, invoice_date, total, status')
            .eq('workspace_id', workspaceId)
            .order('invoice_date', { ascending: true })
        ),
      ]);

      if (clients.error) throw clients.error;

      const vendors = Array.from(
        new Set(
          entries
            .filter((entry) => entry.account_type === 'vendor')
            .map((entry) => entry.account_name)
        )
      ).sort((a, b) => a.localeCompare(b));

      return res.status(200).json({
        clients: clients.data || [],
        vendors,
        entries: entries.map(toEntry),
        invoices: (invoices || []).map((invoice) => ({
          id: invoice.id,
          clientId: invoice.client_id,
          invoiceNo: invoice.invoice_no,
          date: invoice.invoice_date,
          amount: Number(invoice.total),
          status: invoice.status,
        })),
      });
    }

    const body = requireObject(req.body);
    const accountType = body.accountType;
    if (!['customer', 'vendor'].includes(accountType)) {
      throw apiError(400, 'Choose a customer or vendor account.');
    }

    const transactionType = body.transactionType;
    const permittedTypes =
      accountType === 'customer'
        ? ['payment', 'credit_note', 'debit_note']
        : ['payment', 'credit_note', 'debit_note', 'vendor_bill'];
    if (!permittedTypes.includes(transactionType)) {
      throw apiError(400, 'Choose a valid transaction type for this account.');
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      throw apiError(400, 'Amount must be greater than zero and at most 10 crore.');
    }

    const entryDate = optionalDate(body.date, 'Date');
    if (!entryDate) throw apiError(400, 'Choose a transaction date.');

    let clientId = null;
    let accountName;

    if (accountType === 'customer') {
      if (!isUuid(body.clientId)) throw apiError(400, 'Choose a customer.');
      const { data: client, error } = await supabase
        .from('mis_clients')
        .select('id, name')
        .eq('workspace_id', workspaceId)
        .eq('id', body.clientId)
        .maybeSingle();

      if (error) throw error;
      if (!client) throw apiError(404, 'Customer not found.');
      clientId = client.id;
      accountName = client.name;
    } else {
      accountName = requiredText(body.accountName, 'Vendor name', 160);
    }

    const { data, error } = await supabase
      .from('mis_account_entries')
      .insert({
        workspace_id: workspaceId,
        account_type: accountType,
        client_id: clientId,
        account_name: accountName,
        transaction_type: transactionType,
        entry_date: entryDate,
        document_no: boundedText(body.documentNo, 'Document number', 80),
        amount: Math.round(amount * 100) / 100,
        payment_method: boundedText(body.paymentMethod, 'Payment method', 40),
        reference: boundedText(body.reference, 'Reference', 120),
        notes: boundedText(body.notes, 'Notes', 1000),
      })
      .select('id, account_type, client_id, account_name, transaction_type, entry_date, document_no, amount, payment_method, reference, notes, created_at')
      .single();

    if (error) throw error;
    return res.status(201).json({ entry: toEntry(data) });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };
