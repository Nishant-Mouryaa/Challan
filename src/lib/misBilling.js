import { PRODUCTS, priceFreight } from './misRatePlans';
import { classifyContractZone } from './misContractZones.mjs';

/* =========================================================
   MIS BILLING CALCULATIONS

   Pure functions, no I/O. All money is handled in integer
   paise so totals never drift from floating-point error.
   ========================================================= */

export const ZONES = [
  { key: 'local', label: 'Local' },
  { key: 'state', label: 'Regional' },
  { key: 'special', label: 'Zonal' },
  { key: 'metro', label: 'Metro' },
  { key: 'roi', label: 'Rest of India' },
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

function classifyLegacyZone(destination, origin, metroCities) {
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

export function classifyZone(
  destination,
  origin,
  metroCities,
  zonePolicy
) {
  if (
    zonePolicy &&
    zonePolicy.version !== 1 &&
    zonePolicy.version !== 2
  ) {
    throw new Error('Unsupported zone policy version.');
  }

  if (zonePolicy?.version === 2) {
    return classifyContractZone(
      destination,
      metroCities,
      zonePolicy
    );
  }

  return classifyLegacyZone(destination, origin, metroCities);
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
      settings.metro_cities,
      card.zonePolicy
    );

    if (!zone) {
      unrated.push({
        shipmentId: shipment.id,
        consignmentNo: shipment.consignment_no,
        zone: null,
        reason:
          'Destination coverage needs review. Configure the contract city/state mapping or an exact-PIN exception.',
      });
      continue;
    }

    // `card` is the normalised card (see normalizeCard in misRatePlans.js).
    const { product, freightPaise } = priceFreight(
      card,
      // Other carriers have no DTDC series letter, so use the card default.
      shipment.carrier !== 'DTDC' ? { product: '' } : { consignmentNo: shipment.consignment_no },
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
      courierProvider: shipment.carrier === 'INDIA_POST' ? 'India Post' : shipment.carrier === 'BLUE_DART' ? 'Blue Dart' : 'DTDC',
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
   SUPPLY TYPE (decides CGST + SGST versus IGST)

   The first two digits of a GSTIN are the state code, so a
   valid GSTIN on both sides is the most reliable test. When
   the buyer has no valid GSTIN, fall back to comparing state
   names. When nothing is known about the buyer, treat it as
   a same-state supply.
   --------------------------------------------------------- */

const GSTIN_PATTERN = /^\d{2}[A-Z0-9]{13}$/;

export function gstinStateCode(gstin) {
  const value = String(gstin || '').trim().toUpperCase();

  return GSTIN_PATTERN.test(value) ? value.slice(0, 2) : '';
}

export function determineSupplyType(seller, buyer) {
  const sellerCode = gstinStateCode(seller?.gstin);
  const buyerCode = gstinStateCode(buyer?.gstin);

  if (sellerCode && buyerCode) {
    return {
      supplyType: sellerCode === buyerCode ? 'intra' : 'inter',
      basis: 'gstin',
    };
  }

  const sellerState = normalize(seller?.state);
  const buyerState = normalize(buyer?.state);

  if (sellerState && buyerState) {
    return {
      supplyType: sellerState === buyerState ? 'intra' : 'inter',
      basis: 'state',
    };
  }

  return { supplyType: 'intra', basis: 'default' };
}

/* ---------------------------------------------------------
   TOTALS: freight + fuel surcharge + GST (CGST + SGST)
   --------------------------------------------------------- */

export function computeTotals(
  lines,
  { fuelPct = 30, gstRate, supplyType = 'intra' }
) {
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

  // Same state: CGST + SGST (half each). Different state: all IGST.
  const inter = supplyType === 'inter';
  const cgst = inter ? 0 : Math.floor(gstTotal / 2);
  const sgst = inter ? 0 : gstTotal - cgst;
  const igst = inter ? gstTotal : 0;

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

/* ---------------------------------------------------------
   WALK-IN BILL TOTALS

   Each line already carries its own freight, fuel and other
   charges in paise (priced from the cash rate card or typed by
   hand). gstRate 0 gives a cash memo with no tax at all.
   --------------------------------------------------------- */

export function computeWalkinTotals(
  lines,
  { gstRate = 0, supplyType = 'intra' } = {}
) {
  const sum = (key) =>
    lines.reduce((total, line) => total + Number(line[key] || 0), 0);

  const freight = sum('freightPaise');
  const otherCharges = sum('otherPaise');
  const fuel = sum('fuelPaise');
  const taxable = freight + otherCharges + fuel;

  const gstTotal = Math.round((taxable * Number(gstRate || 0)) / 100);
  const inter = supplyType === 'inter';
  const cgst = inter ? 0 : Math.floor(gstTotal / 2);
  const sgst = inter ? 0 : gstTotal - cgst;
  const igst = inter ? gstTotal : 0;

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
