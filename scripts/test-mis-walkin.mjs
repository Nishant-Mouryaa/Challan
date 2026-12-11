import assert from 'node:assert/strict';
import { register } from 'node:module';

// The app is bundled by Next, so its imports omit file extensions and pull
// in server-only modules. For this unit test, resolve extensionless imports
// and swap misApi for the one function the parser needs.
register(
  'data:text/javascript,' +
    encodeURIComponent(`
      export async function resolve(specifier, context, next) {
        if (/misApi$/.test(specifier)) {
          return { url: 'data:text/javascript,' + encodeURIComponent(
            'export function apiError(statusCode, message) { const e = new Error(message); e.statusCode = statusCode; return e; }'
          ), shortCircuit: true };
        }
        try { return await next(specifier, context); }
        catch (error) {
          if (specifier.startsWith('.') && !/\\.\\w+$/.test(specifier)) {
            return next(specifier + '.js', context);
          }
          throw error;
        }
      }
    `)
);

const { computeWalkinTotals } = await import('../src/lib/misBilling.js');
const { parseWalkinBody } = await import('../src/lib/misWalkinApi.js');

const settings = {
  business_name: 'Test Franchise', state: 'Maharashtra', gstin: '27ABCDE1234F1Z5',
  gst_rate: 18, address: '', city: '', pincode: '', phone: '', email: '',
  sac_code: '996812', bank_details: '', terms: '',
};
const line = (extra = {}) => ({ consignmentNo: 'A1', weightKg: '1', freight: '100', fuel: '10', other: '5', ...extra });
const parse = (body) => parseWalkinBody({ docType: 'tax_invoice', lines: [line()], ...body }, settings);

// ---- totals ----
// taxable 115.00, GST 18% = 20.70, gross 135.70 -> 136
let t = computeWalkinTotals([{ freightPaise: 10000, fuelPaise: 1000, otherPaise: 500 }], { gstRate: 18 });
assert.deepEqual([t.taxable, t.cgst, t.sgst, t.igst, t.roundOff, t.total], [11500, 1035, 1035, 0, 30, 13600]);
t = computeWalkinTotals([{ freightPaise: 10000, fuelPaise: 1000, otherPaise: 500 }], { gstRate: 18, supplyType: 'inter' });
assert.deepEqual([t.cgst, t.sgst, t.igst, t.total], [0, 0, 2070, 13600]);
// cash memo: no tax at all
t = computeWalkinTotals([{ freightPaise: 10000, fuelPaise: 1000, otherPaise: 500 }], { gstRate: 0 });
assert.deepEqual([t.cgst, t.sgst, t.igst, t.taxable], [0, 0, 0, 11500]);
assert.equal(t.taxable + t.roundOff, t.total);

// ---- parsing: server rebuilds the figures itself ----
let r = parse({});
assert.equal(r.header.total, 136);
assert.equal(r.header.supplyType, 'intra');
assert.equal(r.header.party.name, 'CASH CUSTOMER');
assert.equal(r.docType, 'tax_invoice');

// customer GSTIN in another state -> IGST
r = parse({ party: { name: 'Acme', gstin: '24ABCDE1234F1Z5' } });
assert.deepEqual([r.header.supplyType, r.header.cgst, r.header.igst], ['inter', 0, 20.7]);

// cash memo: rate forced to 0, customer GSTIN dropped, no tax stored
r = parse({ docType: 'cash_memo', party: { name: 'Ravi', gstin: '24ABCDE1234F1Z5' } });
assert.deepEqual([r.header.gstRate, r.header.cgst, r.header.sgst, r.header.igst, r.header.party.gstin], [0, 0, 0, 0, '']);
assert.equal(r.header.total, 115);

// tamper-proof: any totals the page sends are ignored
r = parse({ total: 1, igst: 999, gstRate: 0 });
assert.equal(r.header.total, 136);

// validation
assert.throws(() => parse({ docType: 'nope' }), /Tax Invoice or Cash Memo/);
assert.throws(() => parse({ lines: [] }), /at least one/);
assert.throws(() => parse({ lines: [line({ freight: '-5' })] }), /non-negative/);
assert.throws(() => parse({ lines: [line({ freight: '0', fuel: '0', other: '0' })] }), /enter an amount/);
assert.throws(() => parse({ party: { name: 'X', gstin: 'BADGSTIN' } }), /GSTIN is not valid/);
assert.throws(() => parseWalkinBody({ docType: 'tax_invoice', lines: [line()] }, { ...settings, gstin: '' }), /valid GSTIN/);
// a cash memo does not need a seller GSTIN
assert.doesNotThrow(() => parseWalkinBody({ docType: 'cash_memo', lines: [line()] }, { ...settings, gstin: '' }));

console.log('walk-in billing tests passed');
