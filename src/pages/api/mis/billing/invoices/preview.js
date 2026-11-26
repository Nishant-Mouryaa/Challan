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
      fuelSurchargePct: 30,
      gstRate: Number(draft.settings.gst_rate),
      pricing: { rates: draft.card.rates, slabKg: Number(draft.card.slab_kg), minCharge: Number(draft.card.min_charge), originCity: draft.settings.origin_city, originState: draft.settings.origin_state, originPincode: draft.settings.origin_pincode, metroCities: draft.settings.metro_cities },
      counts: draft.counts,
      totals: totalsToResponse(draft.totals),
      lines: draft.lines.map(lineToResponse),
      unrated: draft.unrated,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '256kb' } } };
