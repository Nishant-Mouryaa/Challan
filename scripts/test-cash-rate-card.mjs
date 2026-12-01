import assert from 'node:assert/strict';

import {
  calculateCashBookingPrice,
  getDocumentWeightBands,
} from '../src/lib/cashBookingRateCard.mjs';

const documentService = {
  key: 'standard',
  kind: 'slab',
  stepField: 'standardSlabKg',
};

const documentCard = {
  standardSlabKg: '0.25',
  rateTableMaxKg: '3',
  fuelSurchargePct: '0',
  minCharge: '',
  rates: {
    standard: {
      local: { first: '60', second: '80', extra: '' },
    },
  },
};

const weightBands = getDocumentWeightBands(documentCard, documentService);
assert.equal(weightBands.length, 12);
assert.ok(weightBands.includes(1.5));

assert.equal(
  calculateCashBookingPrice(documentCard, documentService, 'local', 0.25)
    .freight,
  60
);
assert.equal(
  calculateCashBookingPrice(documentCard, documentService, 'local', 0.2501)
    .freight,
  80
);
assert.equal(
  calculateCashBookingPrice(documentCard, documentService, 'local', 0.5)
    .freight,
  80
);
assert.equal(
  calculateCashBookingPrice(documentCard, documentService, 'local', 0.5001),
  null
);

const extendedDocumentCard = {
  ...documentCard,
  fuelSurchargePct: '10',
  rates: {
    standard: {
      local: { first: '60', second: '80', extra: '25' },
    },
  },
};

assert.deepEqual(
  calculateCashBookingPrice(
    extendedDocumentCard,
    documentService,
    'local',
    0.62
  ),
  {
    chargeableWeight: 0.75,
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
  180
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
  rates: {
    surface: { local: { first: '', second: '', extra: '30' } },
  },
};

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
