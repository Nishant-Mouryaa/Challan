const hasNumber = (value) =>
  value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

export function getDocumentWeightBands(card, service, maxRows = 100) {
  const step = Number(card[service.stepField]);
  const maxWeight = Number(card.rateTableMaxKg);

  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isFinite(maxWeight) ||
    maxWeight <= 0
  ) {
    return [];
  }

  const rowCount = Math.min(
    maxRows,
    Math.floor(Math.round((maxWeight / step) * 1e6) / 1e6)
  );

  return Array.from({ length: rowCount }, (_, index) =>
    Math.round((index + 1) * step * 1e6) / 1e6
  );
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
    const slabKg = Number(card[service.stepField]);

    if (!hasNumber(rate.first) || !(slabKg > 0)) return null;

    const slabs = Math.max(
      1,
      Math.ceil(Math.round((weight / slabKg) * 1e6) / 1e6)
    );
    if (rate.second !== '' && !hasNumber(rate.second)) return null;
    if (rate.extra !== '' && !hasNumber(rate.extra)) return null;

    chargeableWeight = slabs * slabKg;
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
