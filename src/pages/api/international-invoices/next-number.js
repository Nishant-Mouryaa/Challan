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

    const check = Array.isArray(req.query.check) ? req.query.check[0] : req.query.check;
    if (check !== undefined) {
      const excludeId = Array.isArray(req.query.excludeId)
        ? req.query.excludeId[0]
        : req.query.excludeId;
      const wanted = String(check).trim().toLowerCase();
      const taken =
        Boolean(wanted) &&
        data.some(
          (row) =>
            row.id !== excludeId &&
            String(row.document_number || '').trim().toLowerCase() === wanted
        );
      return res.status(200).json({ number: String(check).trim(), taken });
    }

    const number = computeNextInvoiceNumber(data.map((row) => row.document_number));
    return res.status(200).json({ number });
  } catch (error) {
    console.error('Error working out the next invoice number:', error);
    return res.status(500).json({ error: 'Could not work out the next invoice number.' });
  }
}
