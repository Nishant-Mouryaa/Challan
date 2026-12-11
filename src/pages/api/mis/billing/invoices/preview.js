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

    // Most recent live invoice date, so the page can warn when the
    // chosen date would sit out of order with the number series.
    const { data: latest, error: latestError } = await supabase
      .from('mis_invoices')
      .select('invoice_date')
      .eq('workspace_id', workspaceId)
      .eq('status', 'issued')
      .order('invoice_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestError) throw latestError;

    return res.status(200).json({
      supplyType: draft.supplyType,
      supplyBasis: draft.supplyBasis,
      lastInvoiceDate: latest?.invoice_date || '',
      client: draft.client,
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