import assert from 'node:assert/strict';

import {
  CONTRACT_ZONES,
  DEFAULT_CONTRACT_ZONE_POLICY,
  cleanZonePolicy,
  classifyContractZone,
} from '../src/lib/misContractZones.mjs';
import {
  classifyZone,
  priceShipments,
} from '../src/lib/misBilling.js';

const policy = cleanZonePolicy(DEFAULT_CONTRACT_ZONE_POLICY);
const metros = 'DELHI,MUMBAI,PUNE,AHMEDABAD,BANGALORE';

const classify = (city, state, pincode = '') =>
  classifyContractZone(
    { city, state, pincode },
    metros,
    policy
  );

assert.deepEqual(
  CONTRACT_ZONES.map(({ key }) => key),
  [
    'local',
    'regional',
    'within_zone',
    'special',
    'metro',
    'roi',
  ]
);

assert.deepEqual(cleanZonePolicy(), { version: 1 });

assert.equal(classify('Mumbai', 'Maharashtra'), 'local');
assert.equal(classify('Mira-Bhayandar', 'Maharashtra'), 'local');
assert.equal(classify('Mira Road', 'Maharashtra'), 'local');

assert.equal(classify('Navi Mumbai', 'Maharashtra'), 'regional');
assert.equal(classify('Thane', 'Maharashtra'), 'regional');
assert.equal(classify('Bhiwandi', 'Maharashtra'), 'regional');

assert.equal(classify('Pune', 'Maharashtra'), 'within_zone');
assert.equal(classify('Nagpur', 'Maharashtra'), 'within_zone');
assert.equal(classify('Ahmedabad', 'Gujarat'), 'within_zone');

assert.equal(classify('Delhi', 'Delhi'), 'metro');
assert.equal(classify('Guwahati', 'Assam'), 'special');
assert.equal(classify('Jaipur', 'Rajasthan'), 'roi');

assert.equal(classify('Nashik', 'Maharashtra'), null);
assert.equal(classify('', 'Maharashtra'), null);
assert.equal(classify('', '', '400001'), null);
assert.equal(classify('Jaipur', ''), null);
assert.equal(classify('Mumbai', 'Gujarat'), null);

const exceptionPolicy = cleanZonePolicy({
  ...policy,
  pincodeZones: { '999999': 'regional' },
});

assert.equal(
  classifyContractZone(
    {
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '999999',
    },
    metros,
    exceptionPolicy
  ),
  'regional'
);

assert.throws(() =>
  cleanZonePolicy({
    ...policy,
    regionalCities: ['MUMBAI'],
  })
);
assert.throws(() =>
  cleanZonePolicy({
    ...policy,
    pincodeZones: { '123': 'local' },
  })
);
assert.throws(() =>
  cleanZonePolicy({
    ...policy,
    pincodeZones: { '999999': 'unknown' },
  })
);

const origin = {
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400093',
};

assert.equal(
  classifyZone(
    { city: 'Pune', state: 'Maharashtra', pincode: '411001' },
    origin,
    metros
  ),
  'state'
);
assert.equal(
  classifyZone(
    { city: 'Pune', state: 'Maharashtra', pincode: '411001' },
    origin,
    metros,
    policy
  ),
  'within_zone'
);
assert.throws(() =>
  classifyZone(
    { city: 'Pune', state: 'Maharashtra' },
    origin,
    metros,
    { version: 3 }
  )
);

const rateCard = {
  products: {
    doc_normal: {
      slabKg: 0.5,
      rates: Object.fromEntries(
        CONTRACT_ZONES.map(({ key }, index) => [
          key,
          { first: (index + 1) * 10, extra: 0 },
        ])
      ),
    },
  },
  seriesProducts: {},
  defaultProduct: 'doc_normal',
  minCharge: 0,
  fuelPct: 0,
  zonePolicy: policy,
};
const settings = {
  origin_city: 'Mumbai',
  origin_state: 'Maharashtra',
  origin_pincode: '400093',
  metro_cities: metros,
};
const priced = priceShipments(
  [
    ['Mumbai', 'Maharashtra'],
    ['Thane', 'Maharashtra'],
    ['Pune', 'Maharashtra'],
    ['Ahmedabad', 'Gujarat'],
    ['Delhi', 'Delhi'],
    ['Guwahati', 'Assam'],
    ['Nashik', 'Maharashtra'],
  ].map(([destination_city, destination_state], index) => ({
    id: String(index),
    consignment_no: `M${index}`,
    destination_city,
    destination_state,
    booking_weight_kg: 0.5,
  })),
  rateCard,
  settings
);

assert.deepEqual(
  priced.lines.map(({ zone }) => zone),
  [
    'local',
    'regional',
    'within_zone',
    'within_zone',
    'metro',
    'special',
  ]
);
assert.equal(priced.unrated.length, 1);
assert.equal(priced.unrated[0].consignmentNo, 'M6');
assert.equal(priced.unrated[0].zone, null);

console.log('Contract-zone tests passed.');
