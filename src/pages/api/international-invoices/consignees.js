import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { requireWorkspace } from '../../../lib/apiAuth';

const consigneeFields = [
  'name',
  'company',
  'address',
  'city',
  'pin',
  'country',
  'phone',
  'email',
];

const normalize = (value) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const access = await requireWorkspace(req, res);
  if (!access) return;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from('documents')
      .select('id, consignee:payload->consigneeDetails')
      .eq('workspace_id', access.workspace.id)
      .eq('kind', 'international_invoice')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const seen = new Set();
    const consignees = [];

    for (const row of data) {
      const source = row.consignee;
      if (!source || typeof source !== 'object' || Array.isArray(source)) continue;

      const details = Object.fromEntries(
        consigneeFields.map((field) => [
          field,
          typeof source[field] === 'string' ? source[field].trim() : '',
        ])
      );
      if (!details.name && !details.company && !details.address) continue;

      const key = consigneeFields.map((field) => normalize(details[field])).join('\u001f');
      if (seen.has(key)) continue;
      seen.add(key);
      consignees.push({ id: String(row.id), details });
    }

    return res.status(200).json(consignees);
  } catch (error) {
    console.error('Error loading previous invoice recipients:', error);
    return res.status(500).json({
      error: 'Unable to load previous invoice recipients.',
    });
  }
}
