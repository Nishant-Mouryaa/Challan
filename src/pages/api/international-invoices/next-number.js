import { requireWorkspace } from '../../../lib/apiAuth';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { computeNextInvoiceNumber } from '../../../lib/invoiceNumbering';

/**
 * GET /api/international-invoices/next-number
 *   -> { number }                       the next free invoice number
 * GET /api/international-invoices/next-number?check=ABC/1&excludeId=ID
 *   -> { number, taken }                whether ABC/1 is already used
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const access = await requireWorkspace(req, res);
    if (!access) return;

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('documents')
      .select('id, document_number')
      .eq('workspace_id', access.workspace.id)
      .eq('kind', 'international_invoice')
      .order('created_at', { ascending: false })
      .limit(5000);

    if (error) throw error;

    const isReserved = async (number) => {
      const { data: reservation, error: lookupError } = await supabase
        .from('document_number_reservations')
        .select('number_key')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', 'international_invoice')
        .eq('number_key', String(number).trim().toLowerCase())
        .maybeSingle();
      if (lookupError) throw lookupError;
      return Boolean(reservation);
    };

    const check = Array.isArray(req.query.check) ? req.query.check[0] : req.query.check;
    if (check !== undefined) {
      const excludeId = Array.isArray(req.query.excludeId)
        ? req.query.excludeId[0]
        : req.query.excludeId;
      const wanted = String(check).trim().toLowerCase();
      const ownNumber = excludeId && data.some((row) => row.id === excludeId &&
        String(row.document_number || '').trim().toLowerCase() === wanted);
      const taken =
        Boolean(wanted) &&
        (data.some(
          (row) =>
            row.id !== excludeId &&
            String(row.document_number || '').trim().toLowerCase() === wanted
        ) || (!ownNumber && await isReserved(wanted)));
      return res.status(200).json({ number: String(check).trim(), taken });
    }

    const numbers = data.map((row) => row.document_number);
    let number = computeNextInvoiceNumber(numbers);
    for (let attempt = 0; attempt < 10000; attempt += 1) {
      if (!(await isReserved(number))) return res.status(200).json({ number });
      number = computeNextInvoiceNumber([number, ...numbers]);
    }
    return res.status(409).json({ error: 'No available invoice number found.' });
  } catch (error) {
    console.error('Error working out the next invoice number:', error);
    return res.status(500).json({ error: 'Could not work out the next invoice number.' });
  }
}
