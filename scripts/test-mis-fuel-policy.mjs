import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ratePlansUrl = new URL(
  '../src/lib/misRatePlans',
  import.meta.url
);

let source = await readFile(
  ratePlansUrl,
  'utf8'
);

const zoneModuleUrl = new URL(
  '../src/lib/misContractZones.mjs',
  import.meta.url
).href;

source = source.replace(
  /(['"])\.\/misContractZones\.mjs\1/g,
  JSON.stringify(zoneModuleUrl)
);

const {
  effectiveFuelPct,
  cleanFuelPolicy,
  normalizeCard,
  BRUKER_TEMPLATE,
} = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
);

assert.equal(effectiveFuelPct(), 30);
assert.equal(effectiveFuelPct(null), 30);
assert.equal(
  effectiveFuelPct({
    fuel_policy_version: 2,
    fuel_surcharge_pct: null,
  }),
  30
);

assert.equal(effectiveFuelPct({ fuel_surcharge_pct: 0 }), 30);
assert.equal(
  effectiveFuelPct({
    fuel_policy_version: 1,
    fuel_surcharge_pct: '0',
  }),
  30
);

assert.equal(
  effectiveFuelPct({
    fuel_policy_version: 2,
    fuel_surcharge_pct: '0',
  }),
  0
);
assert.equal(
  effectiveFuelPct({
    fuel_policy_version: 2,
    fuel_surcharge_pct: '40',
  }),
  40
);

assert.deepEqual(
  cleanFuelPolicy({
    fuelPolicyVersion: 2,
    fuelSurchargePct: '0',
  }),
  { fuelSurchargePct: 0, fuelPolicyVersion: 2 }
);
assert.deepEqual(
  cleanFuelPolicy({
    fuelPolicyVersion: 2,
    fuelSurchargePct: '',
  }),
  { fuelSurchargePct: 30, fuelPolicyVersion: 2 }
);
assert.deepEqual(
  cleanFuelPolicy({ fuelSurchargePct: 0 }),
  { fuelSurchargePct: 30, fuelPolicyVersion: 2 }
);
assert.equal(
  cleanFuelPolicy({
    fuelPolicyVersion: 2,
    fuelSurchargePct: '12.345',
  }).fuelSurchargePct,
  12.35
);

for (const value of [-1, 101, 'abc', true, {}]) {
  assert.throws(() =>
    cleanFuelPolicy({
      fuelPolicyVersion: 2,
      fuelSurchargePct: value,
    })
  );
}

assert.throws(() =>
  cleanFuelPolicy({
    fuelPolicyVersion: 99,
    fuelSurchargePct: 30,
  })
);
assert.equal(
  normalizeCard({
    fuel_policy_version: 2,
    fuel_surcharge_pct: 0,
  }).fuelPct,
  0
);
assert.equal(BRUKER_TEMPLATE.fuelSurchargePct, 40);

console.log('Fuel-policy unit tests passed.');
