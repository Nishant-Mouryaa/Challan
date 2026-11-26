import { apiError, isUuid } from './misApi';
import {
  computeTotals,
  fromPaise,
  isSameState,
  priceShipments,
} from './misBilling';

export const SETTINGS_COLUMNS =
  'business_name, address, city, state, pincode, gstin, phone, email, ' +
  'origin_city, origin_state, origin_pincode, metro_cities, invoice_prefix, ' +
  'sac_code, gst_rate, bank_details, terms, updated_at';

export const CARD_COLUMNS =
  'client_id, billing_name, billing_address, billing_state, gstin, ' +
  'fuel_surcharge_pct, slab_kg, min_charge, rates, updated_at';

const SHIPMENT_COLUMNS =
  'id, consignment_no, booking_date, recipient_name, destination_city, ' +
  'destination_state, destination_pincode, booking_weight_kg, tracking_weight_kg';

const MAX_LINES = 2000;
const PAGE = 1000;

export const DEFAULT_SETTINGS = {
  business_name: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  gstin: '',
  phone: '',
  email: '',
  origin_city: '',
  origin_state: '',
  origin_pincode: '',
  metro_cities:
    'DELHI,MUMBAI,KOLKATA,CHENNAI,BANGALORE,BENGALURU,HYDERABAD,AHMEDABAD,PUNE',
  invoice_prefix: 'INV',
  sac_code: '996812',
  gst_rate: 18,
  bank_details: '',
  terms: '',
};

export async function loadSettings(supabase, workspaceId) {
  const { data, error } = await supabase
    .from('mis_billing_settings')
    .select(SETTINGS_COLUMNS)
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (error) throw error;

  return { ...DEFAULT_SETTINGS, ...(data || {}) };
}

export async function loadCard(supabase, workspaceId, clientId) {
  const { data, error } = await supabase
    .from('mis_client_rate_cards')
    .select(CARD_COLUMNS)
    .eq('workspace_id', workspaceId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (error) throw error;

  return data;
}

async function fetchRangeShipments(
  supabase,
  workspaceId,
  clientId,
  from,
  to
) {
  const rows = [];

  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from('mis_shipments')
      .select(SHIPMENT_COLUMNS)
      .eq('workspace_id', workspaceId)
      .eq('client_id', clientId)
      .gte('booking_date', from)
      .lte('booking_date', to)
      .order('booking_date', { ascending: true })
      .order('consignment_no', { ascending: true })
      .range(offset, offset + PAGE - 1);

    if (error) throw error;

    rows.push(...data);

    if (data.length < PAGE) break;

    if (rows.length > MAX_LINES * 5) {
      throw apiError(
        400,
        'That date range has too many consignments. Choose a shorter range.'
      );
    }
  }

  return rows;
}

async function alreadyBilledIds(supabase, workspaceId, ids) {
  const billed = new Set();

  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);

    const { data, error } = await supabase
      .from('mis_invoice_lines')
      .select('shipment_id')
      .eq('workspace_id', workspaceId)
      .eq('active', true)
      .in('shipment_id', chunk);

    if (error) throw error;

    data.forEach((row) => billed.add(row.shipment_id));
  }

  return billed;
}

/* =========================================================
   Build the invoice for a client + booking-date range.
   Used for both the preview and the real creation, so the
   figures the person approves are the figures that are saved.
   ========================================================= */

export async function buildInvoiceDraft(
  supabase,
  workspaceId,
  { clientId, from, to, excludeIds = [] }
) {
  if (!isUuid(clientId)) throw apiError(400, 'Choose a client.');

  if (!from || !to) throw apiError(400, 'Choose a start and end date.');

  if (from > to) {
    throw apiError(400, 'The start date must not be after the end date.');
  }

  const [settings, card] = await Promise.all([
    loadSettings(supabase, workspaceId),
    loadCard(supabase, workspaceId, clientId),
  ]);

  const { data: client, error: clientError } = await supabase
    .from('mis_clients')
    .select('id, name')
    .eq('workspace_id', workspaceId)
    .eq('id', clientId)
    .maybeSingle();

  if (clientError) throw clientError;
  if (!client) throw apiError(404, 'Client not found.');

  if (!card || !Object.keys(card.rates || {}).length) {
    throw apiError(
      400,
      `Add a rate card for ${client.name} before creating an invoice.`
    );
  }

  if (!settings.business_name.trim() || !settings.state.trim()) {
    throw apiError(
      400,
      'Complete the billing profile (business name and state) first.'
    );
  }

  if (
    !settings.origin_city.trim() &&
    settings.origin_pincode.replace(/\D/g, '').length < 3
  ) {
    throw apiError(
      400,
      'Add your origin city or pincode in the billing profile so zones can be worked out.'
    );
  }

  if (!card.billing_state.trim()) {
    throw apiError(
      400,
      `Add the billing state on ${client.name}'s rate card (it decides CGST/SGST or IGST).`
    );
  }

  const inRange = await fetchRangeShipments(
    supabase,
    workspaceId,
    clientId,
    from,
    to
  );

  const billed = await alreadyBilledIds(
    supabase,
    workspaceId,
    inRange.map((row) => row.id)
  );

  const excluded = new Set(excludeIds.filter(isUuid));

  const candidates = inRange.filter(
    (row) => !billed.has(row.id) && !excluded.has(row.id)
  );

  const { lines, unrated } = priceShipments(candidates, card, settings);

  if (lines.length > MAX_LINES) {
    throw apiError(
      400,
      `One invoice can hold ${MAX_LINES} consignments. Choose a shorter date range.`
    );
  }

  // Shipments in the range that no client alias claimed yet.
  const { count: unmappedCount, error: unmappedError } = await supabase
    .from('mis_shipments')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', workspaceId)
    .is('client_id', null)
    .gte('booking_date', from)
    .lte('booking_date', to);

  if (unmappedError) throw unmappedError;

  const sameState = isSameState(card.billing_state, settings.state);

  const totals = computeTotals(lines, {
    fuelPct: card.fuel_surcharge_pct,
    gstRate: settings.gst_rate,
    sameState,
  });

  return {
    client,
    settings,
    card,
    lines,
    unrated,
    totals,
    sameState,
    counts: {
      inRange: inRange.length,
      alreadyBilled: billed.size,
      excluded: inRange.filter((row) => excluded.has(row.id)).length,
      billable: lines.length,
      unrated: unrated.length,
      unmapped: unmappedCount || 0,
    },
  };
}

/* =========================================================
   Response shapes
   ========================================================= */

export function lineToResponse(line) {
  return {
    shipmentId: line.shipmentId,
    consignmentNo: line.consignmentNo,
    bookingDate: line.bookingDate,
    recipientName: line.recipientName,
    destinationCity: line.destinationCity,
    destinationState: line.destinationState,
    destinationPincode: line.destinationPincode,
    weightKg: line.weightKg,
    zone: line.zone,
    freight: fromPaise(line.freightPaise),
  };
}

export function totalsToResponse(totals) {
  return {
    freight: fromPaise(totals.freight),
    fuelSurcharge: fromPaise(totals.fuel),
    taxableValue: fromPaise(totals.taxable),
    cgst: fromPaise(totals.cgst),
    sgst: fromPaise(totals.sgst),
    igst: fromPaise(totals.igst),
    roundOff: fromPaise(totals.roundOff),
    total: fromPaise(totals.total),
  };
}

export function toInvoiceSummary(row) {
  return {
    id: row.id,
    clientId: row.client_id,
    invoiceNo: row.invoice_no,
    invoiceDate: row.invoice_date,
    periodFrom: row.period_from,
    periodTo: row.period_to,
    status: row.status,
    clientName: row.bill_to?.name || '',
    consignmentCount: row.consignment_count,
    total: Number(row.total),
    createdAt: row.created_at,
  };
}

export function toInvoiceDetail(row, lines) {
  return {
    ...toInvoiceSummary(row),
    seller: row.seller,
    billTo: row.bill_to,
    terms: row.terms,
    supplyType: row.supply_type,
    freightTotal: Number(row.freight_total),
    fuelSurchargePct: Number(row.fuel_surcharge_pct),
    fuelSurcharge: Number(row.fuel_surcharge),
    taxableValue: Number(row.taxable_value),
    gstRate: Number(row.gst_rate),
    cgst: Number(row.cgst),
    sgst: Number(row.sgst),
    igst: Number(row.igst),
    roundOff: Number(row.round_off),
    cancelledAt: row.cancelled_at,
    lines: lines.map((line) => ({
      lineNo: line.line_no,
      consignmentNo: line.consignment_no,
      bookingDate: line.booking_date,
      recipientName: line.recipient_name,
      destinationCity: line.destination_city,
      destinationState: line.destination_state,
      destinationPincode: line.destination_pincode,
      weightKg: Number(line.weight_kg),
      zone: line.zone,
      freight: Number(line.freight),
    })),
  };
}
