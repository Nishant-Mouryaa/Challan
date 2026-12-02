import assert from 'node:assert/strict';

import {
  calculateCashBookingPrice,
  getCargoWeightBands,
  getDocumentWeightBands,
} from '../src/lib/cashBookingRateCard.mjs';

const documentService = {
  key: 'standard',
  kind: 'slab',
  stepField: 'standardSlabKg',
};

const documentCard = {
  standardSlabKg: '0.25',
  documentTableMaxKg: '3',
  fuelSurchargePct: '0',
  minCharge: '',
  rates: {
    standard: {
      local: { first: '60', second: '80', extra: '' },
    },
  },
};

const weightBands = getDocumentWeightBands(documentCard, documentService);
assert.deepEqual(weightBands, [
  0.25,
  0.5,
  1,
  1.5,
  2,
  2.5,
  3,
]);

const extendedDocumentCard = {
  ...documentCard,
  fuelSurchargePct: '10',
  rates: {
    standard: {
      local: { first: '60', second: '80', extra: '25' },
    },
  },
};

const documentBoundaries = [
  { actual: 0.25, chargeable: 0.25, freight: 60 },
  { actual: 0.2501, chargeable: 0.5, freight: 80 },
  { actual: 0.5, chargeable: 0.5, freight: 80 },
  { actual: 0.5001, chargeable: 1, freight: 105 },
  { actual: 0.6, chargeable: 1, freight: 105 },
  { actual: 1, chargeable: 1, freight: 105 },
  { actual: 1.0001, chargeable: 1.5, freight: 130 },
  { actual: 1.1, chargeable: 1.5, freight: 130 },
];

documentBoundaries.forEach(({ actual, chargeable, freight }) => {
  const result = calculateCashBookingPrice(
    extendedDocumentCard,
    documentService,
    'local',
    actual
  );
  assert.equal(result.chargeableWeight, chargeable, `weight ${actual} kg`);
  assert.equal(result.freight, freight, `weight ${actual} kg`);
});

assert.deepEqual(
  calculateCashBookingPrice(
    extendedDocumentCard,
    documentService,
    'local',
    0.62
  ),
  {
    chargeableWeight: 1,
    freight: 105,
    fuel: 10.5,
    beforeTax: 115.5,
  }
);
assert.equal(
  calculateCashBookingPrice(
    extendedDocumentCard,
    documentService,
    'local',
    1.5
  ).freight,
  130
);

const cargoService = {
  key: 'surface',
  kind: 'perKg',
  stepField: 'surfaceMinKg',
};
const cargoCard = {
  surfaceMinKg: '10',
  fuelSurchargePct: '0',
  minCharge: '',
  cargoTableMaxKg: '12',
  rates: {
    surface: { local: { first: '', second: '', extra: '30' } },
  },
};

assert.deepEqual(getCargoWeightBands(cargoCard, cargoService), [
  10,
  11,
  12,
]);

const fiveKgMinimumCard = {
  ...cargoCard,
  surfaceMinKg: '5',
  cargoTableMaxKg: '25',
};

const fiveKgBands = getCargoWeightBands(
  fiveKgMinimumCard,
  cargoService
);
assert.equal(fiveKgBands.length, 21);
assert.equal(fiveKgBands[0], 5);
assert.equal(fiveKgBands.at(-1), 25);

assert.deepEqual(
  calculateCashBookingPrice(cargoCard, cargoService, 'local', 10.1),
  {
    chargeableWeight: 11,
    freight: 330,
    fuel: 0,
    beforeTax: 330,
  }
);

console.log('Cash booking rate-card tests passed.');
