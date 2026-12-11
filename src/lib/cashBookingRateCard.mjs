const hasNumber = (value) =>
  value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

export const CASH_ZONES = [
  { key: 'local', label: 'Local' },
  { key: 'regional', label: 'Regional' },
  { key: 'zonal', label: 'Zonal' },
  { key: 'metro', label: 'Metro' },
  { key: 'roi', label: 'Rest of India' },
];

export const CASH_SERVICES = [
  { key: 'standard', label: 'Standard document', kind: 'slab' },
  { key: 'express', label: 'Express document', kind: 'slab' },
  {
    key: 'surface',
    label: 'Surface cargo',
    kind: 'perKg',
    stepField: 'surfaceMinKg',
  },
  { key: 'air', label: 'Air cargo', kind: 'perKg', stepField: 'airMinKg' },
];

export const DOCUMENT_FIRST_SLAB_KG = 0.25;
export const DOCUMENT_LATER_SLAB_KG = 0.5;

export function getDocumentWeightBands(card, _service, maxRows = 100) {
  const maxWeight = Number(
    card.documentTableMaxKg !== undefined
      ? card.documentTableMaxKg
      : 3
  );

  if (
    !Number.isFinite(maxWeight) ||
    maxWeight < DOCUMENT_FIRST_SLAB_KG
  ) {
    return [];
  }

  const bands = [DOCUMENT_FIRST_SLAB_KG];

  if (maxWeight >= DOCUMENT_FIRST_SLAB_KG * 2) {
    bands.push(DOCUMENT_FIRST_SLAB_KG * 2);
  }

  while (
    bands.length < maxRows &&
    bands[bands.length - 1] < maxWeight
  ) {
    const next =
      Math.round(
        (bands[bands.length - 1] + DOCUMENT_LATER_SLAB_KG) * 1e6
      ) / 1e6;

    if (next > maxWeight) break;
    bands.push(next);
  }

  return bands;
}

export function getCargoWeightBands(card, service, maxRows = 100) {
  const maxWeight = Number(
    card.cargoTableMaxKg !== undefined
      ? card.cargoTableMaxKg
      : card.rateTableMaxKg
  );
  const minimumWeight = Number(card[service.stepField]);

  if (
    !Number.isFinite(maxWeight) ||
    maxWeight < 1 ||
    !Number.isFinite(minimumWeight) ||
    minimumWeight < 0
  ) {
    return [];
  }

  const startWeight = Math.max(1, minimumWeight);
  const start = Math.ceil(Math.round(startWeight * 1e6) / 1e6);
  const end = Math.floor(Math.round(maxWeight * 1e6) / 1e6);
  const rowCount = Math.min(maxRows, Math.max(0, end - start + 1));

  return Array.from({ length: rowCount }, (_, index) => start + index);
}

export function calculateCashBookingPrice(card, service, zoneKey, weightKg) {
  const weight = Number(weightKg);
  const rate = card.rates[service.key]?.[zoneKey];

  if (
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !rate ||
    !hasNumber(card.fuelSurchargePct) ||
    Number(card.fuelSurchargePct) > 100 ||
    (card.minCharge !== '' && !hasNumber(card.minCharge))
  ) {
    return null;
  }

  let freight;
  let chargeableWeight;

  if (service.kind === 'slab') {
    if (!hasNumber(rate.first)) return null;
    if (rate.second !== '' && !hasNumber(rate.second)) return null;
    if (rate.extra !== '' && !hasNumber(rate.extra)) return null;

    let slabs;

    if (weight <= DOCUMENT_FIRST_SLAB_KG) {
      slabs = 1;
    } else if (weight <= DOCUMENT_FIRST_SLAB_KG * 2) {
      slabs = 2;
    } else {
      const laterSlabs = Math.ceil(
        Math.round(
          ((weight - DOCUMENT_FIRST_SLAB_KG * 2) /
            DOCUMENT_LATER_SLAB_KG) *
            1e6
        ) / 1e6
      );
      slabs = 2 + Math.max(1, laterSlabs);
    }

    chargeableWeight =
      slabs === 1
        ? DOCUMENT_FIRST_SLAB_KG
        : DOCUMENT_FIRST_SLAB_KG * 2 +
          (slabs - 2) * DOCUMENT_LATER_SLAB_KG;

    if (slabs === 1) {
      freight = Number(rate.first);
    } else if (slabs === 2) {
      if (!hasNumber(rate.second)) return null;
      freight = Number(rate.second);
    } else {
      if (!hasNumber(rate.second) || !hasNumber(rate.extra)) return null;
      freight = Number(rate.second) + (slabs - 2) * Number(rate.extra);
    }
  } else {
    const minimumKg = Number(card[service.stepField]);

    if (!hasNumber(rate.extra) || !Number.isFinite(minimumKg) || minimumKg < 0) {
      return null;
    }

    chargeableWeight = Math.max(
      Math.ceil(Math.round(weight * 1e6) / 1e6),
      minimumKg
    );
    freight = chargeableWeight * Number(rate.extra);
  }

  freight = Math.max(
    Math.round(freight * 100) / 100,
    hasNumber(card.minCharge) ? Number(card.minCharge) : 0
  );

  const fuelPct = hasNumber(card.fuelSurchargePct)
    ? Number(card.fuelSurchargePct)
    : 0;
  const fuel = Math.round(freight * fuelPct) / 100;

  return {
    chargeableWeight,
    freight,
    fuel,
    beforeTax: Math.round((freight + fuel) * 100) / 100,
  };
}
