import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { requireWorkspace } from '../../../lib/apiAuth';

const fields = [
  'company', 'address', 'building', 'area', 'city', 'pin', 'state',
  'phone', 'email', 'idType', 'gstin', 'aadhaar',
];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const access = await requireWorkspace(req, res);
  if (!access) return;

  try {
    const db = getSupabaseAdmin();
    const seen = new Set();
    const consignors = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db
        .from('documents')
        .select('id, consignor:payload->consignorDetails')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', 'international_invoice')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + 999);
      if (error) throw error;
      for (const row of data) {
        if (!row.consignor || typeof row.consignor !== 'object' || Array.isArray(row.consignor)) continue;
        const details = Object.fromEntries(fields.map((field) => [
          field,
          typeof row.consignor[field] === 'string' ? row.consignor[field].trim() : '',
        ]));
        if (!details.company && !details.address) continue;
        const key = fields.map((field) => details[field].toLowerCase().replace(/\s+/g, ' ')).join('\u001f');
        if (seen.has(key)) continue;
        seen.add(key);
        consignors.push({ id: String(row.id), details });
      }
      if (data.length < 1000) break;
    }
    return res.status(200).json(consignors);
  } catch (error) {
    console.error('Error loading previous invoice consignors:', error);
    return res.status(500).json({ error: 'Unable to load previous invoice consignors.' });
  }
}
