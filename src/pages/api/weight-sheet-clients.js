import { apiError, withMisWorkspace } from '../../lib/misApi';

export default withMisWorkspace(['GET', 'POST'], async (req, res, { workspaceId, supabase }) => {
  const table = () => supabase.from('business_records');
  const { data, error } = await table().select('id,payload')
    .eq('workspace_id', workspaceId).eq('kind', 'client')
    .filter('payload->>weightSheetClient', 'eq', 'true').order('id');
  if (error) throw error;
  const clients = data.map((row) => ({ id: String(row.id), name: row.payload.name,
    weightBillingCycleDay: row.payload.weightBillingCycleDay || '' }));
  if (req.method === 'GET') return res.status(200).json(clients);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 120) throw apiError(400, 'Enter a client name of up to 120 characters.');
  if (clients.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    throw apiError(409, 'This weight-sheet client already exists. Select it from the list.');
  }
  const { data: created, error: insertError } = await table()
    .insert({ workspace_id: workspaceId, kind: 'client', payload: { name, weightSheetClient: true } })
    .select('id').single();
  if (insertError) throw insertError;
  return res.status(201).json({ id: String(created.id), name, weightBillingCycleDay: '' });
});
