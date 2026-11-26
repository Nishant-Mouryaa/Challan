import {
  optionalDate,
  requireObject,
  withMisWorkspace,
} from '../../../../../lib/misApi';
import {
  buildInvoiceDraft,
  lineToResponse,
  totalsToResponse,
} from '../../../../../lib/misBillingApi';

export default withMisWorkspace(
  ['POST'],
  async (req, res, { workspaceId, supabase }) => {
    const body = requireObject(req.body);

    const draft = await buildInvoiceDraft(supabase, workspaceId, {
      clientId: body.clientId,
      from: optionalDate(body.from, 'Start date'),
      to: optionalDate(body.to, 'End date'),
      excludeIds: Array.isArray(body.excludeIds) ? body.excludeIds : [],
    });

    return res.status(200).json({
      client: draft.client,
      supplyType: draft.sameState ? 'intra' : 'inter',
      fuelSurchargePct: Number(draft.card.fuel_surcharge_pct),
      gstRate: Number(draft.settings.gst_rate),
      counts: draft.counts,
      totals: totalsToResponse(draft.totals),
      lines: draft.lines.map(lineToResponse),
      unrated: draft.unrated,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '256kb' } } };
