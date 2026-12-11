import assert from 'node:assert/strict';
import {
  ZONES, classifyZone, computeFreightPaise, priceShipments, computeTotals, cleanRates,
  determineSupplyType, gstinStateCode, toPaise,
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

// ---- Supply type: GSTIN state code decides CGST+SGST vs IGST ----
const MH = '27ABCDE1234F1Z5';
const GJ = '24ABCDE1234F1Z5';
assert.equal(gstinStateCode(MH), '27');
assert.equal(gstinStateCode('not-a-gstin'), '');
assert.deepEqual(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, { gstin: MH }), { supplyType: 'intra', basis: 'gstin' });
assert.deepEqual(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, { gstin: GJ }), { supplyType: 'inter', basis: 'gstin' });
// GSTIN wins over a mismatching state name typed in the rate card
assert.equal(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, { gstin: MH, state: 'Gujarat' }).supplyType, 'intra');
// No buyer GSTIN: compare state names, ignoring case and spacing
assert.deepEqual(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, { state: ' maharashtra ' }), { supplyType: 'intra', basis: 'state' });
assert.deepEqual(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, { state: 'Gujarat' }), { supplyType: 'inter', basis: 'state' });
// Nothing known about the buyer: same-state
assert.deepEqual(determineSupplyType({ gstin: MH, state: 'Maharashtra' }, {}), { supplyType: 'intra', basis: 'default' });

// ---- IGST totals: whole tax in one head, same grand total ----
const sample = [{ freightPaise: 19000, odaPaise: 0, riskPaise: 0, miscPaise: 0 }];
const intra = computeTotals(sample, { fuelPct: 10, gstRate: 18, supplyType: 'intra' });
const inter = computeTotals(sample, { fuelPct: 10, gstRate: 18, supplyType: 'inter' });
assert.deepEqual([inter.cgst, inter.sgst, inter.igst], [0, 0, intra.cgst + intra.sgst]);
assert.equal(inter.total, intra.total);
assert.equal(inter.taxable + inter.igst + inter.roundOff, inter.total);
assert.equal(intra.igst, 0);
// default stays same-state, so existing callers are unchanged
assert.deepEqual(computeTotals(sample, { fuelPct: 10, gstRate: 18 }), intra);

// ---- Page maths: rupee inputs through paise give the server's figures ----
const pageLines = [{ freight: 100.1, oda: 0.2, riskSurcharge: 0, misc: 0.1 }];
const viaPage = computeTotals(
  pageLines.map((l) => ({ freightPaise: toPaise(l.freight), odaPaise: toPaise(l.oda), riskPaise: toPaise(l.riskSurcharge), miscPaise: toPaise(l.misc), fuelApplicable: false })),
  { gstRate: 18, supplyType: 'intra' }
);
assert.equal(viaPage.taxable, 10040); // 100.10 + 0.20 + 0.10 with no float drift
assert.equal(viaPage.cgst + viaPage.sgst, Math.round(10040 * 0.18));
assert.equal(viaPage.taxable + viaPage.cgst + viaPage.sgst + viaPage.roundOff, viaPage.total);
assert.equal(viaPage.total % 100, 0);

console.log('all billing calculation tests passed');
