import {
  apiError,
  requireObject,
  requireUuid,
  withMisWorkspace,
} from '../../../../../lib/misApi';
import { toWalkinDetail } from '../../../../../lib/misWalkinApi';

async function loadBill(supabase, workspaceId, id) {
  const { data, error } = await supabase
    .from('mis_walkin_bills')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw apiError(404, 'Bill not found.');

  return toWalkinDetail(data);
}

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { workspaceId, supabase }) => {
    const id = requireUuid(req.query.id, 'Bill');

    if (req.method === 'GET') {
      return res.status(200).json({
        bill: await loadBill(supabase, workspaceId, id),
      });
    }

    const body = requireObject(req.body);

    if (body.action !== 'cancel') {
      throw apiError(400, 'Unsupported action.');
    }

    // The number stays on record; only the status changes.
    const { data, error } = await supabase
      .from('mis_walkin_bills')
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
      .eq('workspace_id', workspaceId)
      .eq('id', id)
      .eq('status', 'issued')
      .select('id');

    if (error) throw error;

    if (!data || data.length === 0) {
      throw apiError(409, 'This bill is already cancelled or does not exist.');
    }

    return res.status(200).json({
      bill: await loadBill(supabase, workspaceId, id),
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '8kb' } } };
