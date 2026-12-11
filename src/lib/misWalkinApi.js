import { apiError } from './misApi';
import {
  computeWalkinTotals,
  determineSupplyType,
  fromPaise,
  gstinStateCode,
} from './misBilling';

/* =========================================================
   WALK-IN (QUICK) BILLS: validation and response shapes

   The page may price lines from the cash rate card or take typed
   amounts, but the server never trusts its totals: it rebuilds
   them from the line amounts with the same maths the page uses.
   ========================================================= */

export const DOC_TYPES = {
  tax_invoice: { label: 'Tax Invoice', prefix: 'QI', taxed: true },
  cash_memo: { label: 'Cash Memo', prefix: 'CM', taxed: false },
};

export const PAYMENT_MODES = ['cash', 'upi', 'card', 'bank', 'credit'];

const MAX_LINES = 100;

const text = (value, label, max) => {
  const result = String(value ?? '').trim();

  if (result.length > max) throw apiError(400, `${label} is too long.`);

  return result;
};

const amountPaise = (value, label) => {
  const n = value === '' || value === null || value === undefined ? 0 : Number(value);

  if (!Number.isFinite(n) || n < 0 || n > 10000000) {
    throw apiError(400, `${label} must be a valid non-negative amount.`);
  }

  return Math.round(n * 100);
};

export function parseWalkinBody(body, settings) {
  const docType = DOC_TYPES[body.docType] ? body.docType : null;

  if (!docType) throw apiError(400, 'Choose Tax Invoice or Cash Memo.');

  const taxed = DOC_TYPES[docType].taxed;

  if (!settings.business_name.trim() || !settings.state.trim()) {
    throw apiError(
      400,
      'Complete the billing profile (business name and state) first.'
    );
  }

  if (taxed && !gstinStateCode(settings.gstin)) {
    throw apiError(
      400,
      'Add a valid GSTIN to the billing profile before issuing a tax invoice.'
    );
  }

  const input = body.party && typeof body.party === 'object' ? body.party : {};
  const gstin = text(input.gstin, 'GSTIN', 15).toUpperCase();

  if (gstin && !gstinStateCode(gstin)) {
    throw apiError(400, 'The customer GSTIN is not valid.');
  }

  const party = {
    name: text(input.name, 'Customer name', 160) || 'CASH CUSTOMER',
    phone: text(input.phone, 'Phone', 20),
    address: text(input.address, 'Address', 400),
    state: text(input.state, 'State', 100),
    gstin: taxed ? gstin : '',
  };

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    throw apiError(400, 'Add at least one consignment.');
  }

  if (body.lines.length > MAX_LINES) {
    throw apiError(400, `A quick bill can hold ${MAX_LINES} consignments.`);
  }

  const lines = body.lines.map((raw, index) => {
    const n = index + 1;
    const weight =
      raw.weightKg === '' || raw.weightKg === null || raw.weightKg === undefined
        ? 0
        : Number(raw.weightKg);

    if (!Number.isFinite(weight) || weight < 0 || weight > 10000) {
      throw apiError(400, `Row ${n}: weight is not valid.`);
    }

    const line = {
      lineNo: n,
      courierProvider: text(raw.courierProvider, `Row ${n} courier`, 80),
      consignmentNo: text(raw.consignmentNo, `Row ${n} AWB`, 100),
      recipientName: text(raw.recipientName, `Row ${n} recipient`, 160),
      destinationCity: text(raw.destinationCity, `Row ${n} city`, 100),
      destinationState: text(raw.destinationState, `Row ${n} state`, 100),
      destinationPincode: text(raw.destinationPincode, `Row ${n} PIN`, 12),
      referenceNo: text(raw.referenceNo, `Row ${n} reference`, 100),
      weightKg: weight,
      pricingSource: raw.pricingSource === 'cash_card' ? 'cash_card' : 'manual',
      pricingService: text(raw.pricingService, `Row ${n} service`, 40),
      pricingZone: text(raw.pricingZone, `Row ${n} zone`, 40),
      freightPaise: amountPaise(raw.freight, `Row ${n} freight`),
      fuelPaise: amountPaise(raw.fuel, `Row ${n} fuel`),
      otherPaise: amountPaise(raw.other, `Row ${n} other charges`),
    };

    if (line.freightPaise + line.fuelPaise + line.otherPaise <= 0) {
      throw apiError(400, `Row ${n}: enter an amount.`);
    }

    return line;
  });

  const paymentMode = PAYMENT_MODES.includes(body.paymentMode)
    ? body.paymentMode
    : 'cash';

  const { supplyType } = taxed
    ? determineSupplyType(
        { gstin: settings.gstin, state: settings.state },
        { gstin: party.gstin, state: party.state }
      )
    : { supplyType: 'intra' };

  const gstRate = taxed ? Number(settings.gst_rate) : 0;
  const totals = computeWalkinTotals(lines, { gstRate, supplyType });

  const header = {
    supplyType,
    gstRate,
    freightTotal: fromPaise(totals.freight),
    otherChargesTotal: fromPaise(totals.otherCharges),
    fuelSurcharge: fromPaise(totals.fuel),
    taxableValue: fromPaise(totals.taxable),
    cgst: fromPaise(totals.cgst),
    sgst: fromPaise(totals.sgst),
    igst: fromPaise(totals.igst),
    roundOff: fromPaise(totals.roundOff),
    total: fromPaise(totals.total),
    paymentMode,
    paymentRef: text(body.paymentRef, 'Payment reference', 100),
    notes: text(body.notes, 'Notes', 400),
    party,
    seller: {
      name: settings.business_name,
      address: settings.address,
      city: settings.city,
      state: settings.state,
      pincode: settings.pincode,
      gstin: settings.gstin,
      phone: settings.phone,
      email: settings.email,
    },
    terms: {
      sacCode: settings.sac_code,
      bankDetails: settings.bank_details,
      notes: settings.terms,
    },
  };

  const storedLines = lines.map(({ freightPaise, fuelPaise, otherPaise, ...rest }) => ({
    ...rest,
    freight: fromPaise(freightPaise),
    fuel: fromPaise(fuelPaise),
    other: fromPaise(otherPaise),
  }));

  return { docType, header, lines: storedLines, totals };
}

export const WALKIN_SUMMARY_COLUMNS =
  'id, doc_type, bill_no, bill_date, status, party, total, ' +
  'payment_mode, consignment_count, created_at';

export function toWalkinSummary(row) {
  return {
    id: row.id,
    docType: row.doc_type,
    billNo: row.bill_no,
    billDate: row.bill_date,
    status: row.status,
    partyName: row.party?.name || '',
    partyPhone: row.party?.phone || '',
    total: Number(row.total),
    paymentMode: row.payment_mode,
    consignmentCount: row.consignment_count,
    createdAt: row.created_at,
  };
}

/* Shaped like an MIS invoice so InvoiceDocument can print it. */
export function toWalkinDetail(row) {
  const taxed = row.doc_type === 'tax_invoice';
  const party = row.party || {};
  const addressLines = [party.address, party.phone ? `Ph: ${party.phone}` : '']
    .filter(Boolean)
    .join('\n');

  return {
    ...toWalkinSummary(row),
    // Fields InvoiceDocument reads:
    invoiceNo: row.bill_no,
    invoiceDate: row.bill_date,
    periodFrom: '',
    periodTo: '',
    documentTitle: taxed ? 'TAX INVOICE' : 'CASH MEMO',
    hideFranchiseLine: true,
    seller: row.seller,
    billTo: {
      name: party.name,
      clientCode: '',
      address: addressLines,
      state: party.state,
      gstin: party.gstin,
    },
    terms: row.terms,
    supplyType: taxed ? row.supply_type : 'none',
    freightTotal: Number(row.freight_total),
    otherChargesTotal: Number(row.other_charges_total),
    fuelSurcharge: Number(row.fuel_surcharge),
    taxableValue: Number(row.taxable_value),
    gstRate: Number(row.gst_rate),
    cgst: Number(row.cgst),
    sgst: Number(row.sgst),
    igst: Number(row.igst),
    roundOff: Number(row.round_off),
    paymentRef: row.payment_ref,
    notes: row.notes,
    cancelledAt: row.cancelled_at,
    lines: (row.lines || []).map((line) => ({
      ...line,
      oda: Number(line.other || 0),
      riskSurcharge: 0,
      misc: 0,
      bookingDate: row.bill_date,
    })),
  };
}
