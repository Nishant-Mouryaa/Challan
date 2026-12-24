import { apiError, isUuid } from './misApi';
import {
  computeTotals,
  determineSupplyType,
  fromPaise,
  priceShipments,
  classifyZone,
} from './misBilling';
import {
  PRODUCTS,
  cardHasRates,
  normalizeCard,
  priceFreight,
} from './misRatePlans';

export const SETTINGS_COLUMNS =
  'business_name, address, city, state, pincode, gstin, phone, email, ' +
  'origin_city, origin_state, origin_pincode, metro_cities, invoice_prefix, ' +
  'sac_code, gst_rate, bank_details, terms, updated_at';

export const CARD_COLUMNS =
  'client_id, client_code, billing_name, billing_address, billing_state, gstin, ' +
  'fuel_surcharge_pct, fuel_policy_version, slab_kg, min_charge, ' +
  'rates, products, series_products, zone_policy, ' +
  'updated_at';

const SHIPMENT_COLUMNS =
  'id, carrier, consignment_no, booking_date, recipient_name, destination_city, ' +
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
  invoice_prefix: 'AN',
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
  { clientId, from, to, excludeIds = [], manualLines = [] }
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

  if (!card || !cardHasRates(card)) {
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

  const pricingCard = normalizeCard(card);

  const { lines: importedLines, unrated } = priceShipments(
    candidates,
    pricingCard,
    settings
  );
  const lines = [...importedLines];

  if (!Array.isArray(manualLines) || manualLines.length > 500) {
    throw apiError(400, 'You can add up to 500 external consignments at a time.');
  }

  for (const [index, item] of manualLines.entries()) {
    const consignmentNo = String(item.consignmentNo || '').trim();
    const courierProvider = String(item.courierProvider || '').trim();
    const weightKg = Number(item.weightKg);
    const destinationCity = String(item.destinationCity || '').trim();
    const destinationState = String(item.destinationState || '').trim();
    const destinationPincode = String(item.destinationPincode || '').trim();

    if (!consignmentNo || consignmentNo.length > 100) {
      throw apiError(400, `External consignment ${index + 1}: enter a valid AWB number.`);
    }
    if (!courierProvider || courierProvider.length > 80) {
      throw apiError(400, `External consignment ${index + 1}: choose a courier provider.`);
    }
    if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 10000) {
      throw apiError(400, `External consignment ${index + 1}: weight must be greater than zero.`);
    }

    const zone = classifyZone(
      { city: destinationCity, state: destinationState, pincode: destinationPincode },
      { city: settings.origin_city, state: settings.origin_state, pincode: settings.origin_pincode },
      settings.metro_cities,
      pricingCard.zonePolicy
    );

    if (!zone) {
      throw apiError(
        400,
        `Destination coverage needs review for external consignment ${consignmentNo}.`
      );
    }

    // External AWBs do not follow DTDC series letters: use the chosen
    // product, otherwise the card's default.
    const { product, freightPaise } = priceFreight(
      pricingCard,
      { product: String(item.product || '') },
      zone,
      weightKg
    );
    if (freightPaise === null) {
      throw apiError(
        400,
        `No ${zone} rate for ${PRODUCTS[product]?.label || product} exists for external consignment ${consignmentNo}.`
      );
    }

    lines.push({
      lineKey: `external:${index}`,
      shipmentId: null,
      consignmentNo,
      bookingDate: item.bookingDate || from,
      recipientName: String(item.recipientName || '').trim(),
      destinationCity,
      destinationState,
      destinationPincode,
      weightKg,
      zone,
      freightPaise,
      courierProvider,
      sourceType: 'external',
      product,
      fuelApplicable: false,
      fuelPct: pricingCard.fuelPct,
      odaPaise: 0,
      riskPaise: 0,
      miscPaise: 0,
      referenceNo: String(item.referenceNo || '').trim(),
    });
  }


  const consignmentKeys = new Set();
  for (const line of lines) {
    const key = `${String(line.courierProvider || 'DTDC').normalize('NFKC').trim().toUpperCase()}::${String(line.consignmentNo || '').normalize('NFKC').trim().toUpperCase()}`;
    if (consignmentKeys.has(key)) {
      throw apiError(400, `Duplicate consignment ${line.consignmentNo} for ${line.courierProvider || 'DTDC'}.`);
    }
    consignmentKeys.add(key);
  }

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

  const { supplyType, basis: supplyBasis } = determineSupplyType(
    { gstin: settings.gstin, state: settings.state },
    { gstin: card.gstin, state: card.billing_state }
  );

  const totals = computeTotals(lines, {
    fuelPct: pricingCard.fuelPct,
    gstRate: settings.gst_rate,
    supplyType,
  });

  return {
    supplyType,
    supplyBasis,
    client,
    settings,
    card,
    pricingCard,
    fuelPct: pricingCard.fuelPct,
    lines,
    unrated,
    totals,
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
    lineKey: line.lineKey,
    shipmentId: line.shipmentId,
    courierProvider: line.courierProvider || 'DTDC',
    sourceType: line.sourceType || 'dtdc',
    product: line.product || '',
    fuelApplicable: Boolean(line.fuelApplicable),
    fuelPct: Number(line.fuelPct ?? 30),
    freightOverride: false,
    consignmentNo: line.consignmentNo,
    bookingDate: line.bookingDate,
    recipientName: line.recipientName,
    destinationCity: line.destinationCity,
    destinationState: line.destinationState,
    destinationPincode: line.destinationPincode,
    weightKg: line.weightKg,
    zone: line.zone,
    freight: fromPaise(line.freightPaise),
    oda: fromPaise(line.odaPaise || 0),
    riskSurcharge: fromPaise(line.riskPaise || 0),
    misc: fromPaise(line.miscPaise || 0),
    referenceNo: line.referenceNo || '',
  };
}

export function applyInvoiceLineEdits(draft, submittedLines) {
  if (!Array.isArray(submittedLines) || submittedLines.length !== draft.lines.length) {
    throw apiError(400, 'The invoice lines changed. Preview the invoice again.');
  }

  const original = new Map(draft.lines.map((line) => [line.lineKey, line]));
  const seen = new Set();
  const lines = submittedLines.map((input) => {
    const key = String(input.lineKey || '');
    const base = original.get(key);
    if (!base || seen.has(key)) throw apiError(400, 'An invoice consignment is invalid or duplicated.');
    seen.add(key);

    const text = (value, label, max) => {
      const result = String(value ?? '').trim();
      if (result.length > max) throw apiError(400, `${label} is too long.`);
      return result;
    };
    const money = (value, label) => {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0 || n > 10000000) throw apiError(400, `${label} must be a valid non-negative amount.`);
      return Math.round(n * 100);
    };
    const consignmentNo = text(input.consignmentNo, 'Consignment number', 100);
    const courierProvider = text(input.courierProvider || base.courierProvider || 'DTDC', 'Courier provider', 80);
    if (!consignmentNo) throw apiError(400, 'Every consignment needs an AWB / consignment number.');
    if (!courierProvider) throw apiError(400, 'Every consignment needs a courier provider.');
    const weight = Number(input.weightKg);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 10000) throw apiError(400, 'Every consignment needs a valid weight.');
    const fuelPct = Number(input.fuelPct ?? 30);
    if (!Number.isFinite(fuelPct) || fuelPct < 0 || fuelPct > 100) throw apiError(400, 'Fuel surcharge must be between 0 and 100%.');

    const destination = {
      city: text(input.destinationCity, 'Destination city', 100),
      state: text(input.destinationState, 'Destination state', 100),
      pincode: text(input.destinationPincode, 'Destination PIN', 12),
    };
    const product = PRODUCTS[input.product] ? input.product : base.product;
    const weightChanged = product !== base.product || weight !== Number(base.weightKg) || destination.city !== base.destinationCity || destination.state !== base.destinationState || destination.pincode !== base.destinationPincode;
    const submittedFreight = money(input.freight, 'Freight');
    let freightPaise = submittedFreight;
    let zone = base.zone;

    if (weightChanged) {
      zone = classifyZone(
        destination,
        {
          city: draft.settings.origin_city,
          state: draft.settings.origin_state,
          pincode: draft.settings.origin_pincode,
        },
        draft.settings.metro_cities,
        draft.pricingCard.zonePolicy
      );

      if (!zone) {
        throw apiError(
          400,
          `Destination coverage needs review for ${consignmentNo}.`
        );
      }
    }

    if (
      weightChanged &&
      submittedFreight === Number(base.freightPaise)
    ) {
      freightPaise = priceFreight(draft.pricingCard, { product, consignmentNo }, zone, weight).freightPaise;
      if (freightPaise === null) throw apiError(400, `No ${zone} rate for ${PRODUCTS[product]?.label || product} exists for ${consignmentNo}.`);
    }

    return {
      ...base,
      consignmentNo,
      courierProvider,
      bookingDate: text(input.bookingDate, 'Booking date', 10),
      recipientName: text(input.recipientName, 'Recipient', 160),
      destinationCity: destination.city,
      destinationState: destination.state,
      destinationPincode: destination.pincode,
      weightKg: weight,
      zone,
      freightPaise,
      product,
      odaPaise: money(input.oda, 'ODA charges'),
      riskPaise: money(input.riskSurcharge, 'Risk surcharge'),
      miscPaise: money(input.misc, 'Miscellaneous charges'),
      referenceNo: text(input.referenceNo, 'Reference number', 100),
      fuelApplicable: Boolean(input.fuelApplicable),
      fuelPct: draft.fuelPct,
    };
  });

  return lines;
}

export function totalsToResponse(totals) {
  return {
    freight: fromPaise(totals.freight),
    otherCharges: fromPaise(totals.otherCharges || 0),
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
  // Rows flagged legacy were stored before IGST was supported: their IGST
  // was always shown as an even CGST/SGST split, so keep showing them so.
  const legacy = Boolean(row.legacy_gst_display);
  const legacyIgstPaise = Math.round(Number(row.igst || 0) * 100);
  const legacyCgstPaise = Math.floor(legacyIgstPaise / 2);
  const supplyType = legacy
    ? 'intra'
    : row.supply_type === 'inter'
      ? 'inter'
      : 'intra';

  return {
    ...toInvoiceSummary(row),
    seller: row.seller,
    billTo: row.bill_to,
    terms: row.terms,
    supplyType,
    freightTotal: Number(row.freight_total),
    otherChargesTotal: Number(row.other_charges_total || 0),
    fuelSurchargePct: Number(row.fuel_surcharge_pct),
    fuelSurcharge: Number(row.fuel_surcharge),
    taxableValue: Number(row.taxable_value),
    gstRate: Number(row.gst_rate),
    cgst: legacy && row.supply_type !== 'intra'
      ? legacyCgstPaise / 100
      : Number(row.cgst),
    sgst: legacy && row.supply_type !== 'intra'
      ? (legacyIgstPaise - legacyCgstPaise) / 100
      : Number(row.sgst),
    igst: legacy ? 0 : Number(row.igst || 0),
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
      courierProvider: line.courier_provider || 'DTDC',
      sourceType: line.source_type || 'dtdc',
      fuelApplicable: Boolean(line.fuel_applicable),
      fuelPct: Number(line.fuel_pct ?? 30),
      fuelAmount: Number(line.fuel_amount || 0),
      oda: Number(line.oda_amount || 0),
      riskSurcharge: Number(line.risk_surcharge || 0),
      misc: Number(line.misc_amount || 0),
      referenceNo: line.reference_number || '',
    })),
  };
}