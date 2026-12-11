import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

import { authenticatedFetch } from '../lib/supabaseClient';
import InvoiceDocument from './InvoiceDocument';
import {
  classifyZone,
  computeWalkinTotals,
  determineSupplyType,
  toPaise,
} from '../lib/misBilling';
import {
  CASH_SERVICES,
  CASH_ZONES,
  calculateCashBookingPrice,
} from '../lib/cashBookingRateCard.mjs';

import s from '../styles/misBilling.module.css';

/* =========================================================
   QUICK BILLS (walk-in customers)

   No client and no rate card needed. Each consignment is priced
   from the cash booking rate card or typed by hand, and the bill
   is either a GST Tax Invoice or a Cash Memo with no GST.
   ========================================================= */

async function requestJson(url, options = {}) {
  const response = await authenticatedFetch(url, options);
  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('The server returned an unexpected response.');
  }

  if (!response.ok) {
    throw new Error(result.error || 'The request could not be completed.');
  }

  return result;
}

const sendJson = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const inr = (value) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const shortDate = (value) => {
  if (!value) return '';

  const [y, m, d] = String(value).slice(0, 10).split('-');

  return d && m && y ? `${d}/${m}/${y}` : value;
};

const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );

const PAYMENT_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank: 'Bank transfer',
  credit: 'On credit',
};

const DOC_LABELS = { tax_invoice: 'Tax Invoice', cash_memo: 'Cash Memo' };

// classifyZone speaks the client rate-card zone names; the cash card
// calls two of them differently.
const CASH_ZONE_FOR = {
  local: 'local',
  state: 'regional',
  special: 'zonal',
  metro: 'metro',
  roi: 'roi',
};

let rowCounter = 0;

const emptyLine = () => ({
  key: `row-${(rowCounter += 1)}`,
  courierProvider: 'DTDC',
  consignmentNo: '',
  recipientName: '',
  destinationCity: '',
  destinationState: '',
  destinationPincode: '',
  weightKg: '',
  pricingService: 'standard',
  pricingZone: '',
  zoneTouched: false,
  freight: '',
  fuel: '',
  other: '',
  mode: 'auto',
});

const emptyForm = () => ({
  docType: 'tax_invoice',
  billDate: todayIso(),
  party: { name: '', phone: '', address: '', state: '', gstin: '' },
  lines: [emptyLine()],
  paymentMode: 'cash',
  paymentRef: '',
  notes: '',
});

const PRICING_FIELDS = [
  'weightKg',
  'pricingService',
  'pricingZone',
  'destinationCity',
  'destinationState',
  'destinationPincode',
];

/* ---------------------------------------------------------
   Container: list / new / view
   --------------------------------------------------------- */

export default function WalkinBills({ profile, onError, onNotice }) {
  const [view, setView] = useState({ name: 'list' });

  return (
    <>
      {view.name === 'list' && (
        <BillList
          onNew={() => setView({ name: 'new' })}
          onOpen={(id) => setView({ name: 'view', id })}
          onError={onError}
        />
      )}

      {view.name === 'new' && (
        <BillForm
          profile={profile}
          onCancel={() => setView({ name: 'list' })}
          onCreated={(bill) => {
            onNotice(`Bill ${bill.billNo} created.`);
            setView({ name: 'view', id: bill.id });
          }}
          onError={onError}
        />
      )}

      {view.name === 'view' && (
        <BillView
          id={view.id}
          onBack={() => setView({ name: 'list' })}
          onError={onError}
          onNotice={onNotice}
        />
      )}
    </>
  );
}

/* ---------------------------------------------------------
   List
   --------------------------------------------------------- */

function BillList({ onNew, onOpen, onError }) {
  const [bills, setBills] = useState(null);

  useEffect(() => {
    let active = true;

    requestJson('/api/mis/billing/walkin')
      .then((result) => active && setBills(result.bills))
      .catch(onError);

    return () => {
      active = false;
    };
  }, [onError]);

  if (!bills) return <p className={s.hint}>Loading quick bills…</p>;

  return (
    <section className={s.card}>
      <div className={s.actions} style={{ marginTop: 0, marginBottom: 14 }}>
        <button className={s.primary} onClick={onNew}>
          New quick bill
        </button>
        <span className={s.hint}>
          For walk-in customers: no client or rate card needed.
        </span>
      </div>

      {bills.length === 0 ? (
        <p className={s.hint}>No quick bills yet.</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Bill no.</th>
                <th>Date</th>
                <th>Type</th>
                <th>Customer</th>
                <th>Payment</th>
                <th className={s.num}>Total (₹)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((bill) => (
                <tr
                  key={bill.id}
                  className={s.rowLink}
                  onClick={() => onOpen(bill.id)}
                >
                  <td>{bill.billNo}</td>
                  <td>{shortDate(bill.billDate)}</td>
                  <td>{DOC_LABELS[bill.docType]}</td>
                  <td>{bill.partyName}</td>
                  <td>{PAYMENT_LABELS[bill.paymentMode]}</td>
                  <td className={s.num}>
                    {bill.status === 'cancelled' ? '—' : inr(bill.total)}
                  </td>
                  <td>
                    <span
                      className={`${s.badge} ${
                        bill.status === 'cancelled' ? s.badgeCancelled : s.badgeOk
                      }`}
                    >
                      {bill.status === 'cancelled' ? 'Cancelled' : 'Issued'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ---------------------------------------------------------
   View one bill
   --------------------------------------------------------- */

function BillView({ id, onBack, onError, onNotice }) {
  const [bill, setBill] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    requestJson(`/api/mis/billing/walkin/${id}`)
      .then((result) => active && setBill(result.bill))
      .catch(onError);

    return () => {
      active = false;
    };
  }, [id, onError]);

  const print = () => {
    const done = () => {
      document.body.classList.remove('printing-invoice');
      window.removeEventListener('afterprint', done);
    };

    document.body.classList.add('printing-invoice');
    window.addEventListener('afterprint', done);
    window.print();
  };

  const cancel = async () => {
    const ok = window.confirm(
      `Cancel bill ${bill.billNo}? The number stays on record and cannot be reused.`
    );

    if (!ok) return;

    setBusy(true);

    try {
      const result = await requestJson(
        `/api/mis/billing/walkin/${id}`,
        sendJson('POST', { action: 'cancel' })
      );

      setBill(result.bill);
      onNotice(`Bill ${result.bill.billNo} cancelled.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  if (!bill) return <p className={s.hint}>Loading bill…</p>;

  return (
    <>
      <div className={s.actions} style={{ marginTop: 0, marginBottom: 16 }}>
        <button className={s.secondary} onClick={onBack}>
          ← All quick bills
        </button>
        <button className={s.primary} onClick={print}>
          Print / save PDF
        </button>
        {bill.status === 'issued' && (
          <button className={s.danger} disabled={busy} onClick={cancel}>
            Cancel bill
          </button>
        )}
      </div>

      <InvoiceDocument invoice={bill} />
    </>
  );
}

/* ---------------------------------------------------------
   New bill
   --------------------------------------------------------- */

function BillForm({ profile, onCancel, onCreated, onError }) {
  const [form, setForm] = useState(emptyForm);
  const [cashCard, setCashCard] = useState(null);
  const [cardLoaded, setCardLoaded] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [busy, setBusy] = useState(false);

  const taxed = form.docType === 'tax_invoice';

  useEffect(() => {
    let active = true;

    requestJson('/api/cash/rate-card')
      .then((result) => active && setCashCard(result.card))
      .catch(() => {})
      .finally(() => active && setCardLoaded(true));

    return () => {
      active = false;
    };
  }, []);

  const origin = useMemo(
    () => ({
      city: profile.originCity,
      state: profile.originState,
      pincode: profile.originPincode,
    }),
    [profile]
  );

  const priceLine = useCallback(
    (line) => {
      if (!cashCard) return line;

      const service = CASH_SERVICES.find((item) => item.key === line.pricingService);
      const price =
        service && line.pricingZone
          ? calculateCashBookingPrice(
              cashCard,
              service,
              line.pricingZone,
              line.weightKg
            )
          : null;

      return price
        ? { ...line, freight: String(price.freight), fuel: String(price.fuel) }
        : line;
    },
    [cashCard]
  );

  const updateLine = (key, patch) => {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line) => {
        if (line.key !== key) return line;

        let next = { ...line, ...patch };

        if ('pricingZone' in patch) next.zoneTouched = true;

        if ('freight' in patch || 'fuel' in patch) next.mode = 'manual';

        // Suggest a zone from the destination until it is picked by hand.
        if (
          cashCard &&
          !next.zoneTouched &&
          ('destinationCity' in patch ||
            'destinationState' in patch ||
            'destinationPincode' in patch)
        ) {
          const zone = classifyZone(
            {
              city: next.destinationCity,
              state: next.destinationState,
              pincode: next.destinationPincode,
            },
            origin,
            profile.metroCities
          );

          if (next.destinationCity || next.destinationState || next.destinationPincode) {
            next.pricingZone = CASH_ZONE_FOR[zone] || '';
          }
        }

        if (
          next.mode === 'auto' &&
          PRICING_FIELDS.some((field) => field in patch)
        ) {
          next = priceLine(next);
        }

        return next;
      }),
    }));
  };

  const repriceLine = (key) => {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line) =>
        line.key === key ? priceLine({ ...line, mode: 'auto' }) : line
      ),
    }));
  };

  const setParty = (patch) =>
    setForm((current) => ({ ...current, party: { ...current.party, ...patch } }));

  // Recent customers, matched on what is being typed in the name box.
  useEffect(() => {
    const q = form.party.name.trim();

    if (q.length < 2) {
      setSuggestions([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(() => {
      requestJson(`/api/mis/billing/walkin?parties=1&q=${encodeURIComponent(q)}`)
        .then((result) => active && setSuggestions(result.parties))
        .catch(() => active && setSuggestions([]));
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.party.name]);

  const gstRate = taxed ? Number(profile.gstRate || 0) : 0;
  const { supplyType } = taxed
    ? determineSupplyType(
        { gstin: profile.gstin, state: profile.state },
        { gstin: form.party.gstin, state: form.party.state }
      )
    : { supplyType: 'intra' };

  const totals = computeWalkinTotals(
    form.lines.map((line) => ({
      freightPaise: toPaise(line.freight || 0),
      fuelPaise: toPaise(line.fuel || 0),
      otherPaise: toPaise(line.other || 0),
    })),
    { gstRate, supplyType }
  );

  const lineTotal = (line) =>
    Number(line.freight || 0) + Number(line.fuel || 0) + Number(line.other || 0);

  const canCreate =
    !busy &&
    form.lines.length > 0 &&
    form.lines.every((line) => lineTotal(line) > 0) &&
    form.billDate &&
    form.billDate <= todayIso();

  const create = async () => {
    setBusy(true);

    try {
      const result = await requestJson(
        '/api/mis/billing/walkin',
        sendJson('POST', {
          docType: form.docType,
          billDate: form.billDate,
          party: form.party,
          lines: form.lines.map((line) => ({
            courierProvider: line.courierProvider,
            consignmentNo: line.consignmentNo,
            recipientName: line.recipientName,
            destinationCity: line.destinationCity,
            destinationState: line.destinationState,
            destinationPincode: line.destinationPincode,
            weightKg: line.weightKg,
            freight: line.freight,
            fuel: line.fuel,
            other: line.other,
            pricingSource: line.mode === 'auto' && cashCard ? 'cash_card' : 'manual',
            pricingService: cashCard ? line.pricingService : '',
            pricingZone: cashCard ? line.pricingZone : '',
          })),
          paymentMode: form.paymentMode,
          paymentRef: form.paymentRef,
          notes: form.notes,
        })
      );

      onCreated(result.bill);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const partyField = (label, key, extra = {}) => (
    <label className={`${s.field} ${extra.wide ? s.wide : ''}`}>
      {label}
      <input
        value={form.party[key]}
        list={extra.list}
        onChange={(e) => setParty({ [key]: e.target.value })}
      />
    </label>
  );

  const cell = (line, key, props = {}) => (
    <input
      aria-label={key}
      value={line[key]}
      onChange={(e) => updateLine(line.key, { [key]: e.target.value })}
      {...props}
    />
  );

  return (
    <>
      <section className={s.card}>
        <h2>New quick bill</h2>
        <div className={s.grid}>
          <label className={s.field}>
            Bill type
            <select
              value={form.docType}
              onChange={(e) => setForm({ ...form, docType: e.target.value })}
            >
              <option value="tax_invoice">GST Tax Invoice</option>
              <option value="cash_memo">Cash Memo (no GST)</option>
            </select>
          </label>
          <label className={s.field}>
            Bill date
            <input
              type="date"
              value={form.billDate}
              max={todayIso()}
              onChange={(e) => setForm({ ...form, billDate: e.target.value })}
            />
          </label>
        </div>

        {!taxed && (
          <div className={s.warn} style={{ marginTop: 12 }}>
            A cash memo charges no GST. If this service is taxable, GST is still
            payable on the sale, so use it only where your accountant has said a
            plain bill is correct.
          </div>
        )}
      </section>

      <section className={s.card}>
        <h2>Customer</h2>
        <p className={s.hint}>
          Only a name is needed. Typing a name shows recent customers to pick
          from.
        </p>
        <div className={s.grid}>
          {partyField('Name', 'name', { list: 'walkin-parties' })}
          {partyField('Phone', 'phone')}
          {partyField('Address', 'address', { wide: true })}
          {partyField('State', 'state')}
          {taxed && partyField('GSTIN (optional)', 'gstin')}
        </div>
        <datalist id="walkin-parties">
          {suggestions.map((party, index) => (
            <option key={`${party.name}-${index}`} value={party.name}>
              {party.phone || ''}
            </option>
          ))}
        </datalist>
        {suggestions.length > 0 && (
          <div className={s.actions} style={{ marginTop: 8 }}>
            {suggestions.slice(0, 5).map((party, index) => (
              <button
                key={`${party.name}-${party.phone}-${index}`}
                type="button"
                className={s.secondary}
                onClick={() => {
                  setParty({
                    name: party.name || '',
                    phone: party.phone || '',
                    address: party.address || '',
                    state: party.state || '',
                    gstin: party.gstin || '',
                  });
                  setSuggestions([]);
                }}
              >
                {party.name}
                {party.phone ? ` · ${party.phone}` : ''}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className={s.card}>
        <h2>Consignments</h2>
        {cardLoaded && !cashCard && (
          <p className={s.hint}>
            No cash booking rate card is saved yet, so amounts are typed by hand.{' '}
            <Link href="/cash-rate-card">Set up the cash rate card</Link> to
            price from it automatically.
          </p>
        )}
        {cashCard && (
          <p className={s.hint}>
            Amounts fill in from the cash rate card once the service, zone and
            weight are set. Typing over an amount switches that row to manual.
          </p>
        )}

        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Courier</th>
                <th>AWB</th>
                <th>Recipient</th>
                <th>City</th>
                <th>State</th>
                <th>PIN</th>
                <th>Weight (kg)</th>
                {cashCard && <th>Service</th>}
                {cashCard && <th>Zone</th>}
                <th className={s.num}>Freight</th>
                <th className={s.num}>Fuel</th>
                <th className={s.num}>Other</th>
                <th className={s.num}>Line total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {form.lines.map((line, index) => (
                <tr key={line.key}>
                  <td>{index + 1}</td>
                  <td>{cell(line, 'courierProvider')}</td>
                  <td>{cell(line, 'consignmentNo')}</td>
                  <td>{cell(line, 'recipientName')}</td>
                  <td>{cell(line, 'destinationCity')}</td>
                  <td>{cell(line, 'destinationState')}</td>
                  <td>{cell(line, 'destinationPincode')}</td>
                  <td>{cell(line, 'weightKg', { type: 'number', step: '0.001', min: '0' })}</td>
                  {cashCard && (
                    <td>
                      <select
                        aria-label="Service"
                        value={line.pricingService}
                        onChange={(e) =>
                          updateLine(line.key, { pricingService: e.target.value })
                        }
                      >
                        {CASH_SERVICES.map((service) => (
                          <option key={service.key} value={service.key}>
                            {service.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  {cashCard && (
                    <td>
                      <select
                        aria-label="Zone"
                        value={line.pricingZone}
                        onChange={(e) =>
                          updateLine(line.key, { pricingZone: e.target.value })
                        }
                      >
                        <option value="">Select…</option>
                        {CASH_ZONES.map((zone) => (
                          <option key={zone.key} value={zone.key}>
                            {zone.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td>{cell(line, 'freight', { type: 'number', step: '0.01', min: '0' })}</td>
                  <td>{cell(line, 'fuel', { type: 'number', step: '0.01', min: '0' })}</td>
                  <td>{cell(line, 'other', { type: 'number', step: '0.01', min: '0' })}</td>
                  <td className={s.num}>{inr(lineTotal(line))}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {cashCard && line.mode === 'manual' && (
                      <button
                        type="button"
                        className={s.secondary}
                        onClick={() => repriceLine(line.key)}
                        title="Price this row from the cash rate card again"
                      >
                        Re-price
                      </button>
                    )}{' '}
                    {form.lines.length > 1 && (
                      <button
                        type="button"
                        className={s.secondary}
                        onClick={() =>
                          setForm({
                            ...form,
                            lines: form.lines.filter((item) => item.key !== line.key),
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {cashCard &&
          form.lines.some(
            (line) =>
              line.mode === 'auto' &&
              line.weightKg &&
              line.pricingZone &&
              !line.freight
          ) && (
            <div className={s.warn} style={{ marginTop: 10 }}>
              The cash rate card has no rate for one or more rows (service, zone
              or weight). Type the amounts for those rows.
            </div>
          )}

        <div className={s.actions}>
          <button
            type="button"
            className={s.secondary}
            onClick={() =>
              setForm({ ...form, lines: [...form.lines, emptyLine()] })
            }
          >
            Add consignment
          </button>
        </div>
      </section>

      <section className={s.card}>
        <h2>Payment and totals</h2>
        <div className={s.grid}>
          <label className={s.field}>
            Payment mode
            <select
              value={form.paymentMode}
              onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
            >
              {Object.entries(PAYMENT_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            Payment reference (UPI / cheque no.)
            <input
              value={form.paymentRef}
              onChange={(e) => setForm({ ...form, paymentRef: e.target.value })}
            />
          </label>
        </div>

        <div className={s.totals} style={{ marginTop: 16 }}>
          <div>
            <span>Freight</span>
            <span>{inr(totals.freight / 100)}</span>
          </div>
          <div>
            <span>Other charges</span>
            <span>{inr(totals.otherCharges / 100)}</span>
          </div>
          <div>
            <span>Fuel surcharge</span>
            <span>{inr(totals.fuel / 100)}</span>
          </div>
          {taxed && (
            <>
              <div>
                <span>Taxable value</span>
                <span>{inr(totals.taxable / 100)}</span>
              </div>
              {supplyType === 'inter' ? (
                <div>
                  <span>IGST ({gstRate}%)</span>
                  <span>{inr(totals.igst / 100)}</span>
                </div>
              ) : (
                <>
                  <div>
                    <span>CGST ({gstRate / 2}%)</span>
                    <span>{inr(totals.cgst / 100)}</span>
                  </div>
                  <div>
                    <span>SGST ({gstRate / 2}%)</span>
                    <span>{inr(totals.sgst / 100)}</span>
                  </div>
                </>
              )}
            </>
          )}
          <div>
            <span>Round off</span>
            <span>{inr(totals.roundOff / 100)}</span>
          </div>
          <div className={s.grand}>
            <span>Grand total</span>
            <span>₹ {inr(totals.total / 100)}</span>
          </div>
        </div>

        <div className={s.actions}>
          <button className={s.primary} disabled={!canCreate} onClick={create}>
            {busy ? 'Creating…' : `Create ${DOC_LABELS[form.docType]}`}
          </button>
          <button className={s.secondary} disabled={busy} onClick={onCancel}>
            Back
          </button>
        </div>
      </section>
    </>
  );
}
