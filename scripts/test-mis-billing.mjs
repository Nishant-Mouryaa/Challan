import assert from 'node:assert/strict';
import {
  ZONES, classifyZone, computeFreightPaise, priceShipments, computeTotals, cleanRates,
} from '../src/lib/misBilling.js';

assert.deepEqual(
  ZONES.map(({ label }) => label),
  ['Local', 'Regional', 'Zonal', 'Metro', 'Rest of India']
);

const origin = { city: 'Mumbai', state: 'Maharashtra', pincode: '400093' };
const metros = 'DELHI,MUMBAI,BANGALORE';

assert.equal(classifyZone({ city: 'ANDHERI', state: 'MAHARASHTRA', pincode: '400059' }, origin, metros), 'local');
assert.equal(classifyZone({ city: 'Mumbai', state: 'Maharashtra', pincode: '' }, origin, metros), 'local');
assert.equal(classifyZone({ city: 'NASHIK', state: 'Maharashtra', pincode: '422001' }, origin, metros), 'state');
assert.equal(classifyZone({ city: 'Delhi', state: 'Delhi', pincode: '110001' }, origin, metros), 'metro');
assert.equal(classifyZone({ city: 'Guwahati', state: 'Assam', pincode: '781001' }, origin, metros), 'special');
assert.equal(classifyZone({ city: 'Jaipur', state: 'Rajasthan', pincode: '302001' }, origin, metros), 'roi');

const card = { slab_kg: 0.5, min_charge: 0, rates: {
  local: { first: 30, extra: 25 }, roi: { first: 60, extra: 50 } } };
const planCard = {
  products: { doc_normal: { slabKg: 0.5, rates: card.rates } },
  seriesProducts: {},
  defaultProduct: 'doc_normal',
  minCharge: 0,
  fuelPct: 30,
};
// 0.3kg -> 1 slab; 0.5 -> 1 slab; 0.51 -> 2; 1.0 -> 2; 1.01 -> 3
assert.equal(computeFreightPaise(0.3, card.rates.local, card), 3000);
assert.equal(computeFreightPaise(0.5, card.rates.local, card), 3000);
assert.equal(computeFreightPaise(0.51, card.rates.local, card), 5500);
assert.equal(computeFreightPaise(1.0, card.rates.local, card), 5500);
assert.equal(computeFreightPaise(1.01, card.rates.local, card), 8000);
assert.equal(computeFreightPaise(0, card.rates.local, card), null);
assert.equal(computeFreightPaise(1, undefined, card), null);
assert.equal(computeFreightPaise(0.2, { first: 10, extra: 5 }, { slab_kg: 0.5, min_charge: 25 }), 2500);

const settings = { origin_city: 'Mumbai', origin_state: 'Maharashtra', origin_pincode: '400093', metro_cities: metros };
const { lines, unrated } = priceShipments([
  { id: '1', consignment_no: 'A', destination_city: 'Andheri', destination_state: 'Maharashtra', destination_pincode: '400058', booking_weight_kg: '0.4' },
  { id: '2', consignment_no: 'B', destination_city: 'Jaipur', destination_state: 'Rajasthan', destination_pincode: '302001', tracking_weight_kg: '1.2', booking_weight_kg: '1' },
  { id: '3', consignment_no: 'C', destination_city: 'Pune', destination_state: 'Maharashtra', destination_pincode: '411001', booking_weight_kg: '1' },
  { id: '4', consignment_no: 'D', destination_city: 'Jaipur', destination_state: 'Rajasthan', destination_pincode: '302001' },
], planCard, settings);
assert.equal(lines.length, 2);
assert.equal(lines[0].freightPaise, 3000);
assert.equal(lines[1].freightPaise, 6000 + 2 * 5000); // 1.2kg -> 3 slabs: 60 + 2x50 = 160
assert.equal(unrated.length, 2);

// Totals: freight 30+160=190, fuel 10% = 19, taxable 209, GST18 = 37.62, gross 246.62 -> 247
let t = computeTotals(lines.map(({ fuelApplicable, fuelPct, ...line }) => line), { fuelPct: 10, gstRate: 18 });
assert.deepEqual(
  [t.freight, t.fuel, t.taxable, t.igst, t.cgst, t.sgst, t.roundOff, t.total],
  [19000, 1900, 20900, 0, 1881, 1881, 38, 24700]);
assert.equal(t.freight + t.fuel + t.cgst + t.sgst + t.igst + t.roundOff, t.total);

const selectedFuel = lines.map((line, index) => ({ ...line, fuelApplicable: index === 0, fuelPct: 30, odaPaise: index === 0 ? 5000 : 0, riskPaise: 0, miscPaise: 0 }));
t = computeTotals(selectedFuel, { fuelPct: 30, gstRate: 18 });
assert.equal(t.fuel, Math.round((selectedFuel[0].freightPaise * 30) / 100));
assert.equal(t.otherCharges, 5000);
assert.equal(t.taxable, t.freight + t.otherCharges + t.fuel);
assert.equal(selectedFuel.every((line) => line.fuelPct === 30), true);

assert.equal(cleanRates({ local: { first: 'x' } }), null);
assert.deepEqual(cleanRates({ local: { first: '30', extra: '' }, roi: { first: '' } }), { local: { first: 30, extra: 0 } });
console.log('all billing calculation tests passed');
