import { PRODUCTS, priceFreight } from './misRatePlans';

/* =========================================================
   MIS BILLING CALCULATIONS

   Pure functions, no I/O. All money is handled in integer
   paise so totals never drift from floating-point error.
   ========================================================= */

export const ZONES = [
  { key: 'local', label: 'Local (same city)' },
  { key: 'state', label: 'Within zone / state' },
  { key: 'metro', label: 'Metro to metro' },
  { key: 'roi', label: 'Rest of India' },
  { key: 'special', label: 'North East / J&K / Islands' },
];

const SPECIAL_STATES = new Set([
  'ARUNACHAL PRADESH',
  'ASSAM',
  'MANIPUR',
  'MEGHALAYA',
  'MIZORAM',
  'NAGALAND',
  'SIKKIM',
  'TRIPURA',
  'JAMMU AND KASHMIR',
  'JAMMU & KASHMIR',
  'LADAKH',
  'ANDAMAN AND NICOBAR ISLANDS',
  'ANDAMAN & NICOBAR',
  'ANDAMAN AND NICOBAR',
  'LAKSHADWEEP',
]);

const normalize = (value) =>
  String(value || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

export const toPaise = (rupees) => Math.round(Number(rupees) * 100);
export const fromPaise = (paise) => paise / 100;

/* ---------------------------------------------------------
   ZONE
   --------------------------------------------------------- */

export function classifyZone(destination, origin, metroCities) {
  const city = normalize(destination.city);
  const state = normalize(destination.state);
  const pin = String(destination.pincode || '').replace(/\D/g, '');

  const originCity = normalize(origin.city);
  const originState = normalize(origin.state);
  const originPin = String(origin.pincode || '').replace(/\D/g, '');

  if (
    (originCity && city && city === originCity) ||
    (originPin.length >= 3 &&
      pin.length >= 3 &&
      pin.slice(0, 3) === originPin.slice(0, 3))
  ) {
    return 'local';
  }

  if (originState && state && state === originState) return 'state';

  const metros = new Set(
    String(metroCities || '')
      .split(',')
      .map(normalize)
      .filter(Boolean)
  );

  if (city && metros.has(city)) return 'metro';

  if (SPECIAL_STATES.has(state)) return 'special';

  return 'roi';
}

/* ---------------------------------------------------------
   FREIGHT FOR ONE CONSIGNMENT
   Returns paise, or null when it cannot be priced.
   --------------------------------------------------------- */

export function computeFreightPaise(weightKg, zoneRate, card) {
  const weight = Number(weightKg);

  if (!Number.isFinite(weight) || weight <= 0) return null;

  if (
    !zoneRate ||
    zoneRate.first === null ||
    zoneRate.first === undefined ||
    zoneRate.first === '' ||
    !Number.isFinite(Number(zoneRate.first))
  ) {
    return null;
  }

  const slab = Number(card.slab_kg) > 0 ? Number(card.slab_kg) : 0.5;

  // Round before ceil so 1.0 / 0.5 never becomes 2.0000000001.
  const slabs = Math.max(
    1,
    Math.ceil(Math.round((weight / slab) * 1e6) / 1e6)
  );

  const first = toPaise(zoneRate.first);
  const extra = Number.isFinite(Number(zoneRate.extra))
    ? toPaise(zoneRate.extra)
    : 0;

  const freight = first + (slabs - 1) * extra;

  return Math.max(freight, toPaise(card.min_charge || 0));
}

/* ---------------------------------------------------------
   PRICE A LIST OF SHIPMENTS
   --------------------------------------------------------- */

export function priceShipments(shipments, card, settings) {
  const origin = {
    city: settings.origin_city,
    state: settings.origin_state,
    pincode: settings.origin_pincode,
  };

  const lines = [];
  const unrated = [];

  for (const shipment of shipments) {
    const weight =
      Number(shipment.tracking_weight_kg) > 0
        ? Number(shipment.tracking_weight_kg)
        : Number(shipment.booking_weight_kg) > 0
          ? Number(shipment.booking_weight_kg)
          : 0;

    const zone = classifyZone(
      {
        city: shipment.destination_city,
        state: shipment.destination_state,
        pincode: shipment.destination_pincode,
      },
      origin,
      settings.metro_cities
    );

    // `card` is the normalised card (see normalizeCard in misRatePlans.js).
    const { product, freightPaise } = priceFreight(
      card,
      { consignmentNo: shipment.consignment_no },
      zone,
      weight
    );

    if (freightPaise === null) {
      unrated.push({
        shipmentId: shipment.id,
        consignmentNo: shipment.consignment_no,
        zone,
        reason:
          weight <= 0
            ? 'No weight on this consignment'
            : `No ${zone} rate for ${PRODUCTS[product]?.label || product} on the rate card`,
      });
      continue;
    }

    lines.push({
      lineKey: `dtdc:${shipment.id}`,
      shipmentId: shipment.id,
      courierProvider: 'DTDC',
      sourceType: 'dtdc',
      product,
      fuelApplicable: false,
      fuelPct: card.fuelPct ?? 30,
      odaPaise: 0,
      riskPaise: 0,
      miscPaise: 0,
      consignmentNo: shipment.consignment_no,
      bookingDate: shipment.booking_date || '',
      recipientName: shipment.recipient_name || '',
      destinationCity: shipment.destination_city || '',
      destinationState: shipment.destination_state || '',
      destinationPincode: shipment.destination_pincode || '',
      weightKg: weight,
      zone,
      freightPaise,
    });
  }

  return { lines, unrated };
}

/* ---------------------------------------------------------
   TOTALS: freight + fuel surcharge + GST (CGST+SGST or IGST)
   --------------------------------------------------------- */

export function computeTotals(lines, { fuelPct = 30, gstRate, sameState }) {
  const freight = lines.reduce((sum, l) => sum + Number(l.freightPaise || 0), 0);
  const otherCharges = lines.reduce((sum, l) => sum + Number(l.odaPaise || 0) + Number(l.riskPaise || 0) + Number(l.miscPaise || 0), 0);

  // New invoices calculate fuel independently for each consignment.
  // Keep the legacy aggregate behaviour for callers using old line shapes.
  const hasLineFuelChoices = lines.some((line) =>
    Object.prototype.hasOwnProperty.call(line, 'fuelApplicable')
  );
  const fuel = hasLineFuelChoices
    ? lines.reduce((sum, line) => {
        if (!line.fuelApplicable) return sum;
        const pct = Number(line.fuelPct ?? fuelPct ?? 30);
        return sum + Math.round((Number(line.freightPaise || 0) * pct) / 100);
      }, 0)
    : Math.round((freight * Number(fuelPct || 0)) / 100);

  const taxable = freight + otherCharges + fuel;
  const gstTotal = Math.round((taxable * Number(gstRate || 0)) / 100);

  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  if (sameState) {
    cgst = Math.floor(gstTotal / 2);
    sgst = gstTotal - cgst;
  } else {
    igst = gstTotal;
  }

  const gross = taxable + gstTotal;
  const rounded = Math.round(gross / 100) * 100;

  return {
    freight,
    otherCharges,
    fuel,
    taxable,
    cgst,
    sgst,
    igst,
    roundOff: rounded - gross,
    total: rounded,
  };
}

export function isSameState(a, b) {
  const x = normalize(a);
  const y = normalize(b);

  return Boolean(x) && x === y;
}

/* ---------------------------------------------------------
   RATE CARD VALIDATION (used by the API)
   --------------------------------------------------------- */

export function cleanRates(input) {
  const rates = {};

  for (const { key } of ZONES) {
    const entry = input?.[key];

    if (!entry) continue;

    const hasFirst =
      entry.first !== '' && entry.first !== null && entry.first !== undefined;

    if (!hasFirst) continue;

    const first = Number(entry.first);
    const extra =
      entry.extra === '' || entry.extra === null || entry.extra === undefined
        ? 0
        : Number(entry.extra);

    if (
      !Number.isFinite(first) ||
      first < 0 ||
      first > 1000000 ||
      !Number.isFinite(extra) ||
      extra < 0 ||
      extra > 1000000
    ) {
      return null;
    }

    rates[key] = {
      first: Math.round(first * 100) / 100,
      extra: Math.round(extra * 100) / 100,
    };
  }

  return rates;
}