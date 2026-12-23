import { requireWorkspace } from '../../../lib/apiAuth';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { collectPreviousSenders } from '../../../utils/challanSenderHistory.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const access = await requireWorkspace(req, res);
  if (!access) return;

  try {
    const supabase = getSupabaseAdmin();
    const seen = new Set();
    const senders = [];
    const batchSize = 500;
    for (let start = 0; senders.length < 200; start += batchSize) {
      const { data, error } = await supabase.from('documents')
        .select('payload, created_at')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', 'challan')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(start, start + batchSize - 1);
      if (error) throw error;
      senders.push(...collectPreviousSenders(data, seen, 200 - senders.length));
      if (data.length < batchSize) break;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json(senders);
  } catch (error) {
    console.error('Unable to load previous challan senders:', error);
    return res.status(500).json({ error: 'Unable to load previous senders.' });
  }
}
