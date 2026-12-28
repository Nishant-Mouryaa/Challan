import { apiError, requireUuid, withMisWorkspace } from '../../lib/misApi';
import { validateWeightMisReport } from '../../utils/weightMis.mjs';

export const config = { api: { bodyParser: { sizeLimit: '3mb' } } };

export default withMisWorkspace(['GET', 'POST', 'PUT', 'DELETE'], async (req, res, { workspaceId, supabase }) => {
  const table = () => supabase.from('weight_mis_reports');
  if (req.method === 'GET') {
    if (req.query.id) {
      const id = requireUuid(req.query.id);
      const { data, error } = await table().select('id,title,sheets,created_at,updated_at')
        .eq('workspace_id', workspaceId).eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) throw apiError(404, 'Report not found.');
      return res.status(200).json({ report: data });
    }
    const { data, error } = await table().select('id,title,created_at,updated_at')
      .eq('workspace_id', workspaceId).order('updated_at', { ascending: false }).limit(200);
    if (error) throw error;
    return res.status(200).json({ reports: data });
  }
  if (req.method === 'DELETE') {
    const id = requireUuid(req.query.id);
    const { data, error } = await table().delete().eq('workspace_id', workspaceId).eq('id', id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw apiError(404, 'Report not found.');
    return res.status(200).json({ deleted: id });
  }
  let report;
  try { report = validateWeightMisReport(req.body); }
  catch (e) { throw apiError(400, e.message); }
  const values = { ...report, updated_at: new Date().toISOString() };
  let query;
  if (req.method === 'PUT') {
    const id = requireUuid(req.query.id);
    query = table().update(values).eq('workspace_id', workspaceId).eq('id', id);
  } else query = table().insert({ ...values, workspace_id: workspaceId });
  const { data, error } = await query.select('id,title,sheets,created_at,updated_at').maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, 'Report not found.');
  return res.status(200).json({ report: data });
});
