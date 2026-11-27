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
      manualLines: Array.isArray(body.manualLines) ? body.manualLines : [],
    });

    return res.status(200).json({
      client: draft.client,
      supplyType: draft.sameState ? 'intra' : 'inter',
      fuelSurchargePct: draft.fuelPct,
      gstRate: Number(draft.settings.gst_rate),
      pricing: {
        // The whole normalised card, so the page can re-price a line the
        // same way the server does when weight, destination or product change.
        card: draft.pricingCard,
        originCity: draft.settings.origin_city,
        originState: draft.settings.origin_state,
        originPincode: draft.settings.origin_pincode,
        metroCities: draft.settings.metro_cities,
      },
      counts: draft.counts,
      totals: totalsToResponse(draft.totals),
      lines: draft.lines.map(lineToResponse),
      unrated: draft.unrated,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '256kb' } } };