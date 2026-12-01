import {
  apiError,
  isUuid,
  requireObject,
  withMisWorkspace,
} from '../../../../lib/misApi';
import { CARD_COLUMNS } from '../../../../lib/misBillingApi';
import {
  cleanProducts,
  cleanSeriesProducts,
  normalizeProducts,
  effectiveFuelPct,
  cleanFuelPolicy,
  EXPLICIT_FUEL_POLICY_VERSION,
} from '../../../../lib/misRatePlans';
import { cleanZonePolicy } from '../../../../lib/misContractZones.mjs';

const toCard = (row) =>
  row && {
    clientCode: row.client_code || '',
    billingName: row.billing_name,
    billingAddress: row.billing_address,
    billingState: row.billing_state,
    gstin: row.gstin,
    fuelSurchargePct: effectiveFuelPct(row),
    fuelPolicyVersion: EXPLICIT_FUEL_POLICY_VERSION,
    zonePolicy: cleanZonePolicy(row.zone_policy),
    slabKg: Number(row.slab_kg),
    minCharge: Number(row.min_charge),
    // Old zone-only cards come back as "Normal documents".
    products: normalizeProducts(row),
    seriesProducts: row.series_products || {},
    updatedAt: row.updated_at,
  };

const text = (value, label, max) => {
  if (value === undefined || value === null) return '';

  if (typeof value !== 'string') {
    throw apiError(400, `${label} must be text.`);
  }

  const clean = value.normalize('NFKC').trim();

  if (clean.length > max) {
    throw apiError(400, `${label} must not exceed ${max} characters.`);
  }

  return clean;
};

export default withMisWorkspace(
  ['GET', 'PUT'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      const { data: clients, error: clientError } = await supabase
        .from('mis_clients')
        .select('id, name')
        .eq('workspace_id', workspaceId)
        .order('name', { ascending: true })
        .limit(1000);

      if (clientError) throw clientError;

      const { data: cards, error: cardError } = await supabase
        .from('mis_client_rate_cards')
        .select(CARD_COLUMNS)
        .eq('workspace_id', workspaceId)
        .limit(1000);

      if (cardError) throw cardError;

      const byClient = new Map(cards.map((card) => [card.client_id, card]));

      return res.status(200).json({
        clients: clients.map((client) => ({
          id: client.id,
          name: client.name,
          card: toCard(byClient.get(client.id)) || null,
        })),
      });
    }

    const body = requireObject(req.body);

    if (!isUuid(body.clientId)) throw apiError(400, 'Choose a client.');

    const products = cleanProducts(body.products);

    if (products === null) {
      throw apiError(400, 'Every rate must be a number of zero or more.');
    }

    const seriesProducts = cleanSeriesProducts(body.seriesProducts);

    let fuelPolicy;

    try {
      fuelPolicy = cleanFuelPolicy(body);
    } catch (error) {
      throw apiError(400, error.message);
    }

    let zonePolicy;

    try {
      zonePolicy = cleanZonePolicy(body.zonePolicy);
    } catch (error) {
      throw apiError(400, error.message);
    }

    const slab = Number(products.doc_normal?.slabKg ?? 0.5);
    const min = Number(body.minCharge ?? 0);

    if (!Number.isFinite(slab) || slab <= 0 || slab > 100) {
      throw apiError(400, 'Slab weight must be more than 0 and up to 100 kg.');
    }

    if (!Number.isFinite(min) || min < 0 || min > 1000000) {
      throw apiError(400, 'Minimum charge must be zero or more.');
    }

    const gstin = text(body.gstin, 'GSTIN', 20).toUpperCase();

    if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gstin)) {
      throw apiError(400, 'GSTIN is not in a valid format.');
    }

    const { data: client, error: clientError } = await supabase
      .from('mis_clients')
      .select('id')
      .eq('workspace_id', workspaceId)
      .eq('id', body.clientId)
      .maybeSingle();

    if (clientError) throw clientError;
    if (!client) throw apiError(404, 'Client not found.');

    if (zonePolicy.version === 2) {
      const { data: settings, error: settingsError } = await supabase
        .from('mis_billing_settings')
        .select('origin_city')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (settingsError) throw settingsError;

      const originCity = String(settings?.origin_city || '')
        .normalize('NFKC')
        .trim()
        .toUpperCase();

      if (!['MUMBAI', 'BOMBAY'].includes(originCity)) {
        throw apiError(
          400,
          'Set the billing origin city to Mumbai before enabling this coverage model.'
        );
      }
    }

    const { data: existingCard, error: existingCardError } = await supabase
      .from('mis_client_rate_cards')
      .select('zone_policy')
      .eq('workspace_id', workspaceId)
      .eq('client_id', body.clientId)
      .maybeSingle();

    if (existingCardError) throw existingCardError;

    if (
      existingCard?.zone_policy?.version === 2 &&
      zonePolicy.version !== 2
    ) {
      throw apiError(
        409,
        'This card uses six-zone coverage. Reload the billing page before saving.'
      );
    }

    const { data, error } = await supabase
      .from('mis_client_rate_cards')
      .upsert(
        {
          workspace_id: workspaceId,
          client_id: body.clientId,
          client_code: text(body.clientCode, 'Client code', 40),
          billing_name: text(body.billingName, 'Billing name', 160),
          billing_address: text(body.billingAddress, 'Billing address', 400),
          billing_state: text(body.billingState, 'Billing state', 80),
          gstin,
          fuel_surcharge_pct: fuelPolicy.fuelSurchargePct,
          fuel_policy_version: fuelPolicy.fuelPolicyVersion,
          zone_policy: zonePolicy,
          slab_kg: slab,
          min_charge: min,
          // Keep the old column in step so older code still sees document rates.
          rates: products.doc_normal?.rates || {},
          products,
          series_products: seriesProducts,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'workspace_id,client_id' }
      )
      .select(CARD_COLUMNS)
      .single();

    if (error) throw error;

    return res.status(200).json({ card: toCard(data) });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };