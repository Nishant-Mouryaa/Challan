import test from 'node:test';
import assert from 'node:assert/strict';
import { billingPeriod, inBillingPeriod } from '../src/utils/weightBillingPeriods.mjs';
import { applyShippingAddressDefaults, setManualShippingField } from '../src/utils/invoiceShippingDefaults.mjs';
import { calculateWeightMis } from '../src/utils/weightMis.mjs';

test('billing periods include the start and exclude the next cycle start', () => {
  const november = billingPeriod('2026-11', 25);
  assert.deepEqual(november, { start: '2026-11-25', end: '2026-12-25' });
  assert.equal(inBillingPeriod('2026-11-25', november), true);
  assert.equal(inBillingPeriod('2026-12-25', november), false);
  assert.equal(inBillingPeriod('2026-12-25', billingPeriod('2026-12', 25)), true);
});

test('billing periods handle short months and year boundaries', () => {
  assert.deepEqual(billingPeriod('2028-01', 31), { start: '2028-01-31', end: '2028-02-29' });
  assert.deepEqual(billingPeriod('2026-12', 1), { start: '2026-12-01', end: '2027-01-01' });
  assert.throws(() => billingPeriod('2026-13', 25));
  assert.throws(() => billingPeriod('2026-11', 32));
});

test('shipping defaults follow party city and country and retain manual edits, including blanks', () => {
  let invoice = applyShippingAddressDefaults({ consignorDetails: { city: 'Mumbai' }, consigneeDetails: { city: 'Paris', country: 'France' } });
  assert.equal(invoice.origin, 'Mumbai');
  assert.equal(invoice.destination, 'France');
  assert.equal(invoice.portOfDischarge, 'Paris');
  assert.equal(invoice.finalDestination, 'France');
  invoice = setManualShippingField(invoice, 'origin', '');
  invoice = setManualShippingField(invoice, 'finalDestination', 'Lyon');
  invoice = applyShippingAddressDefaults({ ...invoice, consignorDetails: { city: 'Delhi' }, consigneeDetails: { city: 'Rome', country: 'Italy' } });
  assert.equal(invoice.origin, '');
  assert.equal(invoice.portOfLoading, undefined);
  assert.equal(invoice.destination, 'Italy');
  assert.equal(invoice.portOfDischarge, 'Rome');
  assert.equal(invoice.finalDestination, 'Lyon');
});

test('saved shipping values without automatic metadata are preserved', () => {
  assert.equal(applyShippingAddressDefaults({ origin: 'Dubai', consignorDetails: { city: 'Delhi' } }).origin, 'Dubai');
});

test('generated MIS uses whole kilogram chargeable weight', () => {
  const result = calculateWeightMis({ actual: 10.2, l: '', w: '', h: '', chargeable: '' },
    { divisor: 4750, minimum: 10, rate: 40, roundChargeable: true });
  assert.equal(result.chargeable, 11);
  assert.equal(result.cost, 440);
});
