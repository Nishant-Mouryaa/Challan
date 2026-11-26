import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';

import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import { ZONES, classifyZone, computeFreightPaise } from '../lib/misBilling';
import { convertAmountToWords } from '../utils/amountInWords';

import s from '../styles/misBilling.module.css';

/* ---------------------------------------------------------
   Helpers
   --------------------------------------------------------- */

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

const zoneLabel = Object.fromEntries(ZONES.map((z) => [z.key, z.label]));

function previousMonthRange() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);

  const iso = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;

  return { from: iso(first), to: iso(last) };
}

const EMPTY_PROFILE = {
  businessName: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  gstin: '',
  phone: '',
  email: '',
  originCity: '',
  originState: '',
  originPincode: '',
  metroCities: '',
  invoicePrefix: 'INV',
  sacCode: '996812',
  gstRate: 18,
  bankDetails: '',
  terms: '',
};

const emptyCard = () => ({
  clientCode: '',
  billingName: '',
  billingAddress: '',
  billingState: '',
  gstin: '',
  fuelSurchargePct: 0,
  slabKg: 0.5,
  minCharge: 0,
  rates: {},
});

const TABS = [
  { key: 'invoices', label: 'Invoices' },
  { key: 'new', label: 'New invoice' },
  { key: 'rates', label: 'Rate cards' },
  { key: 'profile', label: 'Billing profile' },
];

/* ---------------------------------------------------------
   Page
   --------------------------------------------------------- */

export default function MisBillingPage() {
  const [tab, setTab] = useState('invoices');
  const [openInvoiceId, setOpenInvoiceId] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [clients, setClients] = useState([]); // with card
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  const reportError = useCallback((e) => {
    setNotice('');
    setError(e.message || 'Something went wrong.');
  }, []);

  const loadSetup = useCallback(async () => {
    const [cards, settings] = await Promise.all([
      requestJson('/api/mis/billing/rate-cards'),
      requestJson('/api/mis/billing/settings'),
    ]);

    setClients(cards.clients);
    setProfile({ ...EMPTY_PROFILE, ...settings.settings });
    setProfileLoaded(true);
  }, []);

  useEffect(() => {
    loadSetup()
      .catch(reportError)
      .finally(() => setLoading(false));
  }, [loadSetup, reportError]);

  const switchTab = (next) => {
    setTab(next);
    setError('');
    setNotice('');

    if (next !== 'invoices') setOpenInvoiceId('');
  };

  const openInvoice = (id) => {
    setTab('invoices');
    setOpenInvoiceId(id);
    setError('');
  };

  const profileReady = Boolean(profile.businessName && profile.state);
  const ratedCount = clients.filter(
    (c) => c.card && Object.keys(c.card.rates || {}).length
  ).length;

  return (
    <MainLayout>
      <Head>
        <title>MIS billing</title>
      </Head>

      <div className={s.page}>
        <header className={s.header}>
          <div className={s.eyebrow}>COURIER BILLING</div>
          <h1>MIS billing</h1>
          <p>
            Your MIS already sorts every consignment under its client. Pick a client and a
            date range, and the bill is built from those consignments using that
            client&apos;s rate card.
          </p>
        </header>

        <nav className={s.tabs} aria-label="Billing sections">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`${s.tab} ${tab === item.key ? s.tabActive : ''}`}
              onClick={() => switchTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {error && <div className={s.error} role="alert">{error}</div>}
        {notice && <div className={s.notice} role="status">{notice}</div>}

        {loading ? (
          <p className={s.hint}>Loading…</p>
        ) : (
          <>
            {tab !== 'profile' && profileLoaded && !profileReady && (
              <div className={s.warn}>
                Fill in your <strong>Billing profile</strong> (business name, state, origin
                city) before creating invoices.
              </div>
            )}

            {tab === 'invoices' && (
              <InvoicesTab
                openInvoiceId={openInvoiceId}
                onOpen={openInvoice}
                onClose={() => setOpenInvoiceId('')}
                onError={reportError}
                onNotice={setNotice}
              />
            )}

            {tab === 'new' && (
              <NewInvoiceTab
                clients={clients}
                ratedCount={ratedCount}
                onCreated={(invoice) => {
                  setNotice(`Invoice ${invoice.invoiceNo} created.`);
                  openInvoice(invoice.id);
                }}
                onError={reportError}
                onGoRates={() => switchTab('rates')}
              />
            )}

            {tab === 'rates' && (
              <RateCardsTab
                clients={clients}
                onSaved={(clientId, card) => {
                  setClients((list) =>
                    list.map((c) => (c.id === clientId ? { ...c, card } : c))
                  );
                  setNotice('Rate card saved.');
                  setError('');
                }}
                onError={reportError}
              />
            )}

            {tab === 'profile' && (
              <ProfileTab
                profile={profile}
                onSaved={(next) => {
                  setProfile({ ...EMPTY_PROFILE, ...next });
                  setNotice('Billing profile saved.');
                  setError('');
                }}
                onError={reportError}
              />
            )}
          </>
        )}
      </div>
    </MainLayout>
  );
}

/* =========================================================
   BILLING PROFILE
   ========================================================= */

function ProfileTab({ profile, onSaved, onError }) {
  const [form, setForm] = useState(profile);
  const [busy, setBusy] = useState(false);

  const set = (key) => (event) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);

    try {
      const result = await requestJson(
        '/api/mis/billing/settings',
        sendJson('PUT', form)
      );

      onSaved(result.settings);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const text = (key, label, extra = {}) => (
    <label className={`${s.field} ${extra.wide ? s.wide : ''}`}>
      {label}
      {extra.area ? (
        <textarea value={form[key] ?? ''} onChange={set(key)} />
      ) : (
        <input
          value={form[key] ?? ''}
          onChange={set(key)}
          maxLength={extra.max}
          inputMode={extra.numeric ? 'numeric' : undefined}
        />
      )}
    </label>
  );

  return (
    <form onSubmit={save}>
      <section className={s.card}>
        <h2>Your business (appears on invoices)</h2>
        <p className={s.hint}>This is the seller block printed at the top of every bill.</p>
        <div className={s.grid}>
          {text('businessName', 'Business name', { max: 160 })}
          {text('gstin', 'GSTIN', { max: 20 })}
          {text('phone', 'Phone', { max: 30 })}
          {text('email', 'Email', { max: 120 })}
          {text('address', 'Address', { wide: true, max: 400 })}
          {text('city', 'City', { max: 80 })}
          {text('state', 'State', { max: 80 })}
          {text('pincode', 'Pincode', { max: 6, numeric: true })}
        </div>
      </section>

      <section className={s.card}>
        <h2>Zones and tax</h2>
        <p className={s.hint}>
          Zones are worked out from where you book from. A consignment to the same city is
          Local, the same state is Within state, a listed metro is Metro, the North East,
          J&amp;K and islands are Special, everything else is Rest of India.
        </p>
        <div className={s.grid}>
          {text('originCity', 'Origin city', { max: 80 })}
          {text('originState', 'Origin state', { max: 80 })}
          {text('originPincode', 'Origin pincode', { max: 6, numeric: true })}
          {text('metroCities', 'Metro cities (comma separated)', { wide: true, max: 600 })}
          <label className={s.field}>
            GST rate (%)
            <input
              type="number"
              min="0"
              max="40"
              step="0.01"
              value={form.gstRate}
              onChange={set('gstRate')}
            />
          </label>
          {text('sacCode', 'SAC code', { max: 12 })}
          {text('invoicePrefix', 'Invoice number prefix', { max: 12 })}
        </div>
      </section>

      <section className={s.card}>
        <h2>Bank details and terms</h2>
        <div className={s.grid}>
          {text('bankDetails', 'Bank details (printed on the invoice)', {
            wide: true,
            area: true,
          })}
          {text('terms', 'Terms / notes', { wide: true, area: true })}
        </div>
      </section>

      <button className={s.primary} disabled={busy}>
        {busy ? 'Saving…' : 'Save billing profile'}
      </button>
    </form>
  );
}

/* =========================================================
   RATE CARDS
   ========================================================= */

function RateCardsTab({ clients, onSaved, onError }) {
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState(emptyCard());
  const [busy, setBusy] = useState(false);

  const selected = clients.find((c) => c.id === selectedId);

  const choose = (client) => {
    setSelectedId(client.id);
    setForm({ ...emptyCard(), ...(client.card || {}) });
  };

  const set = (key) => (event) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  const setRate = (zone, field) => (event) =>
    setForm((f) => ({
      ...f,
      rates: {
        ...f.rates,
        [zone]: { ...(f.rates?.[zone] || {}), [field]: event.target.value },
      },
    }));

  const copyFrom = (sourceId) => {
    const source = clients.find((c) => c.id === sourceId);

    if (source?.card) {
      setForm((f) => ({
        ...f,
        slabKg: source.card.slabKg,
        minCharge: source.card.minCharge,
        rates: JSON.parse(JSON.stringify(source.card.rates || {})),
      }));
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);

    try {
      const result = await requestJson(
        '/api/mis/billing/rate-cards',
        sendJson('PUT', { ...form, clientId: selectedId })
      );

      onSaved(selectedId, result.card);
      setForm({ ...emptyCard(), ...result.card });
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  if (!clients.length) {
    return (
      <section className={s.card}>
        <h2>No clients yet</h2>
        <p className={s.hint}>
          Clients are created when you import your PUDO bookings in <strong>DTDC MIS</strong>.
          Import once, then come back to set their rates.
        </p>
      </section>
    );
  }

  return (
    <div className={s.split}>
      <div className={s.clientList} role="listbox" aria-label="Clients">
        {clients.map((client) => {
          const rated = client.card && Object.keys(client.card.rates || {}).length;

          return (
            <button
              key={client.id}
              type="button"
              role="option"
              aria-selected={client.id === selectedId}
              className={`${s.clientItem} ${client.id === selectedId ? s.clientItemActive : ''}`}
              onClick={() => choose(client)}
            >
              <span>{client.name}</span>
              <span className={`${s.badge} ${rated ? s.badgeOk : s.badgeNo}`}>
                {rated ? 'Rated' : 'No rates'}
              </span>
            </button>
          );
        })}
      </div>

      {!selected ? (
        <section className={s.card}>
          <h2>Choose a client</h2>
          <p className={s.hint}>Select a client on the left to set their rate card.</p>
        </section>
      ) : (
        <form onSubmit={save}>
          <section className={s.card}>
            <h2>{selected.name}</h2>
            <p className={s.hint}>
              Freight = first-slab rate + extra-slab rate for each further slab of weight.
              Leave a zone blank if you don&apos;t serve it for this client; those
              consignments will be listed as unrated instead of billed.
            </p>

            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th className={s.num}>First slab (₹)</th>
                    <th className={s.num}>Each extra slab (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {ZONES.map(({ key, label }) => (
                    <tr key={key}>
                      <td>{label}</td>
                      {['first', 'extra'].map((field) => (
                        <td key={field} className={s.num}>
                          <input
                            className={`${s.rateInput} ${s.field}`}
                            style={{ padding: '6px 8px', display: 'inline-block' }}
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`${label} ${field}`}
                            value={form.rates?.[key]?.[field] ?? ''}
                            onChange={setRate(key, field)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={s.grid} style={{ marginTop: 18 }}>
              <label className={s.field}>
                Slab size (kg)
                <input type="number" min="0.001" step="0.001" value={form.slabKg} onChange={set('slabKg')} />
              </label>
              <label className={s.field}>
                Minimum charge per consignment (₹)
                <input type="number" min="0" step="0.01" value={form.minCharge} onChange={set('minCharge')} />
              </label>
            </div>
          </section>

          <section className={s.card}>
            <h2>Bill-to details</h2>
            <p className={s.hint}>
              The state decides tax: same state as you means CGST + SGST, a different state means IGST.
            </p>
            <div className={s.grid}>
              <label className={s.field}>
                Client code (printed on invoice)
                <input value={form.clientCode || ''} onChange={set('clientCode')} maxLength={40} />
              </label>
              <label className={s.field}>
                Billing name (blank uses the client name)
                <input value={form.billingName} onChange={set('billingName')} maxLength={160} />
              </label>
              <label className={s.field}>
                Billing state
                <input value={form.billingState} onChange={set('billingState')} maxLength={80} />
              </label>
              <label className={s.field}>
                GSTIN
                <input value={form.gstin} onChange={set('gstin')} maxLength={20} />
              </label>
              <label className={`${s.field} ${s.wide}`}>
                Billing address
                <textarea value={form.billingAddress} onChange={set('billingAddress')} maxLength={400} />
              </label>
            </div>
          </section>

          <div className={s.actions}>
            <button className={s.primary} disabled={busy}>
              {busy ? 'Saving…' : 'Save rate card'}
            </button>

            <label className={s.field} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              Copy rates from
              <select
                value=""
                onChange={(e) => e.target.value && copyFrom(e.target.value)}
                style={{ padding: '7px 8px' }}
              >
                <option value="">Choose client…</option>
                {clients
                  .filter((c) => c.id !== selectedId && c.card)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
              </select>
            </label>
          </div>
        </form>
      )}
    </div>
  );
}

/* =========================================================
   NEW INVOICE
   ========================================================= */

function NewInvoiceTab({ clients, ratedCount, onCreated, onError, onGoRates }) {
  const defaults = useMemo(previousMonthRange, []);
  const [clientId, setClientId] = useState('');
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [excluded, setExcluded] = useState([]);
  const [manualLines, setManualLines] = useState([]);
  const [manual, setManual] = useState({
    courierProvider: 'Blue Dart', consignmentNo: '', bookingDate: defaults.from,
    recipientName: '', destinationCity: '', destinationState: '',
    destinationPincode: '', weightKg: '', referenceNo: '',
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');

  const ratedClients = clients.filter((c) => c.card && Object.keys(c.card.rates || {}).length);

  const calculateTotals = (lines, source) => {
    const freight = lines.reduce((sum, line) => sum + Number(line.freight || 0), 0);
    const other = lines.reduce((sum, line) => sum + Number(line.oda || 0) + Number(line.riskSurcharge || 0) + Number(line.misc || 0), 0);
    const fuel = lines.reduce((sum, line) => sum + (line.fuelApplicable ? Math.round(Number(line.freight || 0) * 100 * 0.30) / 100 : 0), 0);
    const taxable = freight + other + fuel;
    const gstRate = Number(source.gstRate || 0);
    const gst = Math.round(taxable * gstRate) / 100;
    const cgst = source.supplyType === 'intra' ? Math.floor(gst * 100 / 2) / 100 : 0;
    const sgst = source.supplyType === 'intra' ? Math.round((gst - cgst) * 100) / 100 : 0;
    const igst = source.supplyType === 'inter' ? gst : 0;
    const gross = taxable + gst;
    const total = Math.round(gross);
    return { freight, otherCharges: other, fuelSurcharge: fuel, taxableValue: taxable, cgst, sgst, igst, roundOff: total - gross, total };
  };

  const updateLine = (lineKey, field, value) => {
    setPreview((current) => {
      if (!current) return current;
      const lines = current.lines.map((line) => {
        if (line.lineKey !== lineKey) return line;
        const updated = { ...line, [field]: field === 'fuelApplicable' ? Boolean(value) : value };
        if (field === 'freight') updated.freightOverride = true;
        if (['weightKg', 'destinationCity', 'destinationState', 'destinationPincode'].includes(field) && !line.freightOverride) {
          const zone = classifyZone(
            { city: updated.destinationCity, state: updated.destinationState, pincode: updated.destinationPincode },
            { city: current.pricing.originCity, state: current.pricing.originState, pincode: current.pricing.originPincode },
            current.pricing.metroCities
          );
          const paise = computeFreightPaise(updated.weightKg, current.pricing.rates?.[zone], { slab_kg: current.pricing.slabKg, min_charge: current.pricing.minCharge });
          if (paise !== null) updated.freight = paise / 100;
          updated.zone = zone;
        }
        return updated;
      });
      return { ...current, lines, totals: calculateTotals(lines, current) };
    });
  };

  const runPreview = async (nextExcluded = excluded, nextManual = manualLines) => {
    setBusy('preview');
    try {
      const result = await requestJson('/api/mis/billing/invoices/preview', sendJson('POST', {
        clientId, from, to, excludeIds: nextExcluded, manualLines: nextManual,
      }));
      setPreview(result);
      setExcluded(nextExcluded);
    } catch (e) {
      setPreview(null);
      onError(e);
    } finally {
      setBusy('');
    }
  };

  const addManual = (event) => {
    event.preventDefault();
    if (!manual.consignmentNo.trim() || !manual.weightKg || !manual.destinationCity.trim()) {
      onError(new Error('Enter at least the courier, AWB number, destination city and weight.'));
      return;
    }
    const next = [...manualLines, { ...manual, weightKg: Number(manual.weightKg) }];
    setManualLines(next);
    setManual({ ...manual, consignmentNo: '', recipientName: '', weightKg: '' });
    setPreview(null);
  };

  const create = async () => {
    setBusy('create');
    try {
      const result = await requestJson('/api/mis/billing/invoices', sendJson('POST', {
        clientId, from, to, excludeIds: excluded, manualLines,
        lines: preview.lines,
      }));
      onCreated(result.invoice);
    } catch (e) {
      onError(e);
    } finally {
      setBusy('');
    }
  };

  if (!ratedClients.length) {
    return <section className={s.card}><h2>Set up a rate card first</h2><p className={s.hint}>No client has a rate card yet ({ratedCount} of {clients.length}).</p><button className={s.primary} onClick={onGoRates}>Open rate cards</button></section>;
  }

  const t = preview?.totals;
  const field = (label, value, onChange, type = 'text', step) => (
    <label className={s.field}>{label}<input type={type} step={step} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>
  );

  return (
    <>
      <section className={s.card}>
        <h2>Choose client and billing period</h2>
        <p className={s.hint}>DTDC shipments are imported automatically. Add Blue Dart, Maruti Logistics, India Post or another courier below. All providers use the selected client's DTDC rate card.</p>
        <div className={s.grid}>
          <label className={s.field}>Client<select value={clientId} onChange={(e) => { setClientId(e.target.value); setPreview(null); setExcluded([]); }}><option value="">Select a client…</option>{ratedClients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className={s.field}>Booked from<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreview(null); }} /></label>
          <label className={s.field}>Booked to<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreview(null); }} /></label>
        </div>
        <form onSubmit={addManual} style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #e7eaee' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>Add external consignment</h3>
          <div className={s.grid}>
            {field('Courier provider', manual.courierProvider, (v) => setManual({ ...manual, courierProvider: v }))}
            {field('AWB / consignment number', manual.consignmentNo, (v) => setManual({ ...manual, consignmentNo: v }))}
            {field('Booking date', manual.bookingDate, (v) => setManual({ ...manual, bookingDate: v }), 'date')}
            {field('Recipient', manual.recipientName, (v) => setManual({ ...manual, recipientName: v }))}
            {field('Destination city', manual.destinationCity, (v) => setManual({ ...manual, destinationCity: v }))}
            {field('Destination state', manual.destinationState, (v) => setManual({ ...manual, destinationState: v }))}
            {field('Destination PIN', manual.destinationPincode, (v) => setManual({ ...manual, destinationPincode: v }))}
            {field('Weight (kg)', manual.weightKg, (v) => setManual({ ...manual, weightKg: v }), 'number', '0.001')}
            {field('Reference number', manual.referenceNo, (v) => setManual({ ...manual, referenceNo: v }))}
          </div>
          <div className={s.actions}><button className={s.secondary} type="submit">Add consignment to draft</button><span className={s.hint}>{manualLines.length} external consignment(s) queued</span></div>
        </form>
        {manualLines.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p className={s.hint}>External entries use the client's DTDC zone and weight slabs. Courier names are retained internally and are not printed as a separate invoice column.</p>
            {manualLines.map((line, index) => (
              <div key={`${line.courierProvider}-${line.consignmentNo}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderBottom: '1px solid #eee', fontSize: 12 }}>
                <span>{line.courierProvider} · {line.consignmentNo} · {line.weightKg} kg · {line.destinationCity}</span>
                <button type="button" className={s.secondary} onClick={() => { setManualLines((items) => items.filter((_, i) => i !== index)); setPreview(null); }}>Remove</button>
              </div>
            ))}
          </div>
        )}
        <div className={s.actions}><button className={s.primary} disabled={!clientId || !from || !to || Boolean(busy)} onClick={() => runPreview([], manualLines)}>{busy === 'preview' ? 'Working…' : 'Preview bill'}</button></div>
      </section>

      {preview && (
        <section className={s.card}>
          <h2>{preview.client.name}</h2>
          <p className={s.hint}>{shortDate(from)} to {shortDate(to)} · {preview.supplyType === 'intra' ? 'CGST + SGST' : 'IGST'} · Fuel surcharge 30% (select per consignment) · GST {preview.gstRate}%</p>
          <div className={s.stats}><div className={s.stat}><strong>{preview.lines.length}</strong><span>Consignments</span></div><div className={s.stat}><strong>{preview.counts.alreadyBilled}</strong><span>Already billed</span></div><div className={s.stat}><strong>{preview.counts.unrated}</strong><span>Unable to price</span></div><div className={s.stat}><strong>{preview.counts.unmapped}</strong><span>Unmapped DTDC</span></div></div>
          {preview.unrated.length > 0 && <div className={s.warn}>{preview.unrated.length} DTDC shipment(s) could not be priced and are excluded from this invoice.</div>}
          <label style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '12px 0', fontSize: 13, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={preview.lines.length > 0 && preview.lines.every((line) => line.fuelApplicable)}
              onChange={(e) => {
                const enabled = e.target.checked;
                setPreview((current) => {
                  const lines = current.lines.map((line) => ({ ...line, fuelApplicable: enabled }));
                  return { ...current, lines, totals: calculateTotals(lines, current) };
                });
              }}
            />
            Charge this client 30% fuel surcharge on all consignments in this invoice
          </label>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>#</th><th>Consignment</th><th>Provider</th><th>Date</th><th>Recipient</th><th>Destination</th><th>State</th><th>PIN</th><th>Weight</th><th>Freight</th><th>Reference no.</th><th>ODA</th><th>RS</th><th>Misc</th><th>Fuel 30%</th></tr></thead>
              <tbody>{preview.lines.map((line, i) => (
                <tr key={line.lineKey}>
                  <td>{i + 1}</td>
                  <td><input aria-label="Consignment number" value={line.consignmentNo} onChange={(e) => updateLine(line.lineKey, 'consignmentNo', e.target.value)} /></td>
                  <td><input aria-label="Courier provider" value={line.courierProvider || 'DTDC'} onChange={(e) => updateLine(line.lineKey, 'courierProvider', e.target.value)} /></td>
                  <td><input type="date" aria-label="Booking date" value={line.bookingDate || ''} onChange={(e) => updateLine(line.lineKey, 'bookingDate', e.target.value)} /></td>
                  <td><input aria-label="Recipient" value={line.recipientName || ''} onChange={(e) => updateLine(line.lineKey, 'recipientName', e.target.value)} /></td>
                  <td><input aria-label="Destination city" value={line.destinationCity || ''} onChange={(e) => updateLine(line.lineKey, 'destinationCity', e.target.value)} /></td>
                  <td><input aria-label="Destination state" value={line.destinationState || ''} onChange={(e) => updateLine(line.lineKey, 'destinationState', e.target.value)} /></td>
                  <td><input aria-label="Destination PIN" value={line.destinationPincode || ''} onChange={(e) => updateLine(line.lineKey, 'destinationPincode', e.target.value)} /></td>
                  <td><input type="number" step="0.001" aria-label="Weight kg" value={line.weightKg} onChange={(e) => updateLine(line.lineKey, 'weightKg', e.target.value)} /></td>
                  <td><input type="number" step="0.01" aria-label="Freight" value={line.freight} onChange={(e) => updateLine(line.lineKey, 'freight', e.target.value)} /></td>
                  <td><input aria-label="Reference number" value={line.referenceNo || ''} onChange={(e) => updateLine(line.lineKey, 'referenceNo', e.target.value)} /></td>
                  <td><input type="number" step="0.01" aria-label="ODA" value={line.oda || 0} onChange={(e) => updateLine(line.lineKey, 'oda', e.target.value)} /></td>
                  <td><input type="number" step="0.01" aria-label="Risk surcharge" value={line.riskSurcharge || 0} onChange={(e) => updateLine(line.lineKey, 'riskSurcharge', e.target.value)} /></td>
                  <td><input type="number" step="0.01" aria-label="Miscellaneous charges" value={line.misc || 0} onChange={(e) => updateLine(line.lineKey, 'misc', e.target.value)} /></td>
                  <td><input type="checkbox" aria-label={`Apply fuel surcharge to ${line.consignmentNo}`} checked={Boolean(line.fuelApplicable)} onChange={(e) => updateLine(line.lineKey, 'fuelApplicable', e.target.checked)} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className={s.hint}>All shipment rows are editable before invoice creation. Changing weight or destination recalculates freight using the selected client's DTDC rate card unless you manually override freight.</p>
          <div className={s.totals}>
            <div><span>Freight</span><span>{inr(t.freight)}</span></div>
            <div><span>ODA + RS + Misc</span><span>{inr(t.otherCharges)}</span></div>
            <div><span>Fuel surcharge</span><span>{inr(t.fuelSurcharge)}</span></div>
            <div><span>Taxable value</span><span>{inr(t.taxableValue)}</span></div>
            {preview.supplyType === 'intra' ? <><div><span>CGST ({preview.gstRate / 2}%)</span><span>{inr(t.cgst)}</span></div><div><span>SGST ({preview.gstRate / 2}%)</span><span>{inr(t.sgst)}</span></div></> : <div><span>IGST ({preview.gstRate}%)</span><span>{inr(t.igst)}</span></div>}
            <div><span>Round off</span><span>{inr(t.roundOff)}</span></div><div className={s.grand}><span>Grand total</span><span>₹ {inr(t.total)}</span></div>
          </div>
          <div className={s.actions}><button className={s.primary} disabled={Boolean(busy) || !preview.lines.length} onClick={create}>{busy === 'create' ? 'Creating…' : `Create invoice (${preview.lines.length} consignments)`}</button></div>
        </section>
      )}
    </>
  );
}

/* =========================================================
   INVOICE LIST + VIEW
   ========================================================= */

function InvoicesTab({ openInvoiceId, onOpen, onClose, onError, onNotice }) {
  const [invoices, setInvoices] = useState(null);

  const load = useCallback(async () => {
    const result = await requestJson('/api/mis/billing/invoices?pageSize=100');
    setInvoices(result.invoices);
  }, []);

  useEffect(() => {
    if (openInvoiceId) return;

    load().catch(onError);
  }, [openInvoiceId, load, onError]);

  if (openInvoiceId) {
    return (
      <InvoiceView
        id={openInvoiceId}
        onBack={onClose}
        onError={onError}
        onNotice={onNotice}
      />
    );
  }

  if (!invoices) return <p className={s.hint}>Loading invoices…</p>;

  if (!invoices.length) {
    return (
      <section className={s.card}>
        <h2>No invoices yet</h2>
        <p className={s.hint}>
          Set your billing profile and a client&apos;s rate card, then create your first
          invoice from <strong>New invoice</strong>.
        </p>
      </section>
    );
  }

  return (
    <section className={s.card}>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Invoice no.</th>
              <th>Date</th>
              <th>Client</th>
              <th>Period</th>
              <th className={s.num}>Consignments</th>
              <th className={s.num}>Total (₹)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className={s.rowLink} onClick={() => onOpen(inv.id)}>
                <td><strong>{inv.invoiceNo}</strong></td>
                <td>{shortDate(inv.invoiceDate)}</td>
                <td>{inv.clientName}</td>
                <td>{shortDate(inv.periodFrom)} – {shortDate(inv.periodTo)}</td>
                <td className={s.num}>{inv.consignmentCount}</td>
                <td className={s.num}>{inv.status === 'cancelled' ? '—' : inr(inv.total)}</td>
                <td>
                  <span className={`${s.badge} ${inv.status === 'cancelled' ? s.badgeCancelled : s.badgeOk}`}>
                    {inv.status === 'cancelled' ? 'Cancelled' : 'Issued'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function InvoiceView({ id, onBack, onError, onNotice }) {
  const [invoice, setInvoice] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let active = true;

    requestJson(`/api/mis/billing/invoices/${id}`)
      .then((result) => active && setInvoice(result.invoice))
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

  const downloadExcel = async () => {
    setBusy('xlsx');

    try {
      const response = await authenticatedFetch(
        `/api/mis/billing/invoices/${id}?format=xlsx`
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'The Excel file could not be created.');
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');

      link.href = url;
      link.download = `Invoice-${invoice.invoiceNo.replace(/[^A-Za-z0-9-]+/g, '-')}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      onError(e);
    } finally {
      setBusy('');
    }
  };

  const cancel = async () => {
    const ok = window.confirm(
      `Cancel invoice ${invoice.invoiceNo}? Its consignments become billable again. ` +
        'The invoice number stays on record and cannot be reused.'
    );

    if (!ok) return;

    setBusy('cancel');

    try {
      const result = await requestJson(
        `/api/mis/billing/invoices/${id}`,
        sendJson('POST', { action: 'cancel' })
      );

      setInvoice(result.invoice);
      onNotice(`Invoice ${result.invoice.invoiceNo} cancelled.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy('');
    }
  };

  if (!invoice) return <p className={s.hint}>Loading invoice…</p>;

  const intra = invoice.supplyType === 'intra';

  return (
    <>
      <div className={s.actions} style={{ marginTop: 0, marginBottom: 16 }}>
        <button className={s.secondary} onClick={onBack}>← All invoices</button>
        <button className={s.primary} onClick={print}>Print / save PDF</button>
        <button className={s.secondary} disabled={busy === 'xlsx'} onClick={downloadExcel}>
          {busy === 'xlsx' ? 'Preparing…' : 'Download Excel'}
        </button>
        {invoice.status === 'issued' && (
          <button className={s.danger} disabled={busy === 'cancel'} onClick={cancel}>
            Cancel invoice
          </button>
        )}
      </div>

      <article className={s.invoice} data-print-area>
        {invoice.status === 'cancelled' && <div className={s.cancelledStamp}>CANCELLED</div>}

        <header className={s.legacyHeader}>
          <div className={s.dotRule} />
          <h1>{invoice.seller.name}</h1>
          <strong>Authorised Franchisee of : DTDC Express Ltd.</strong>
          <p>{invoice.seller.address}</p>
          <p>{[invoice.seller.city, invoice.seller.state, invoice.seller.pincode].filter(Boolean).join(' ')}</p>
          {invoice.seller.phone && <p>Phone : {invoice.seller.phone}</p>}
          {invoice.seller.email && <p>E-Mail : {invoice.seller.email}</p>}
          <div className={s.dashRule} />
          <h2>TAX INVOICE</h2>
        </header>

        <section className={s.legacyMeta}>
          <div>
            <p>GST NO. <b>: {invoice.seller.gstin || ''}</b></p>
            <p>Invoice No <b>: {invoice.invoiceNo}</b></p>
            <p>Invoice Date <b>: {shortDate(invoice.invoiceDate)}</b></p>
            <p>SAC Code <b>: {invoice.terms?.sacCode || ''}</b></p>
          </div>
          <div>
            <p>Page : 1</p>
            <p>Period From : {shortDate(invoice.periodFrom)}</p>
            <p>Period To : {shortDate(invoice.periodTo)}</p>
          </div>
        </section>

        <div className={s.dashRule} />
        <section className={s.legacyBillTo}>
          <div className={s.clientCode}>Code : {invoice.billTo.clientCode || ''}</div>
          <div>To : &nbsp; <strong>{invoice.billTo.name}</strong></div>
          {invoice.billTo.address && <div className={s.clientAddress}>{invoice.billTo.address}</div>}
          {invoice.billTo.state && <div className={s.clientAddress}> {invoice.billTo.state}</div>}
          {invoice.billTo.gstin && <div>GST Number : {invoice.billTo.gstin}</div>}
        </section>

        <div className={s.dashRule} />
        <div className={s.legacyTableWrap}>
          <table className={s.legacyTable}>
            <thead>
              <tr>
                <th>Sl</th>
                <th>Consignment<br/>Number</th>
                <th>Booking<br/>Date</th>
                <th>Destination<br/>City</th>
                <th className={s.legacyNum}>Weight<br/>Kgs/Gm</th>
                <th className={s.legacyNum}>Freight<br/>Charges</th>
                <th className={s.legacyNum}>ODA+RS<br/>+Misc<br/>Charges</th>
                <th className={s.legacyNum}>Total</th>
                <th>RefNo</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line) => (
                <tr key={line.lineNo}>
                  <td>{line.lineNo}</td>
                  <td>{line.consignmentNo}</td>
                  <td>{shortDate(line.bookingDate)}</td>
                  <td>{line.destinationCity}</td>
                  <td className={s.legacyNum}>{Number(line.weightKg).toFixed(3)}</td>
                  <td className={s.legacyNum}>{inr(line.freight)}</td>
                  <td className={s.legacyNum}>{inr(line.oda + line.riskSurcharge + line.misc)}</td>
                  <td className={s.legacyNum}>{inr(line.freight + line.oda + line.riskSurcharge + line.misc)}</td>
                  <td>{line.referenceNo || ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="4" className={s.legacyNum}>Total</td>
                <td className={s.legacyNum}>{invoice.lines.reduce((sum, line) => sum + Number(line.weightKg || 0), 0).toFixed(3)}</td>
                <td className={s.legacyNum}>{inr(invoice.freightTotal)}</td>
                <td className={s.legacyNum}>{inr(invoice.otherChargesTotal)}</td>
                <td className={s.legacyNum}>{inr(invoice.freightTotal + invoice.otherChargesTotal)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className={s.dashRule} />

        <section className={s.legacyTotals}>
          <div><span>TOTAL</span><span>{inr(invoice.freightTotal + invoice.otherChargesTotal)}</span></div>
          <div><span>Fuel</span><span>{inr(invoice.fuelSurcharge)}</span></div>
          <div><span>Taxable Value</span><span>{inr(invoice.taxableValue)}</span></div>
          {intra ? (
            <>
              <div><span>SGST ({invoice.gstRate / 2}%)</span><span>{inr(invoice.sgst)}</span></div>
              <div><span>CGST ({invoice.gstRate / 2}%)</span><span>{inr(invoice.cgst)}</span></div>
            </>
          ) : <div><span>IGST ({invoice.gstRate}%)</span><span>{inr(invoice.igst)}</span></div>}
          {invoice.roundOff !== 0 && <div><span>Round Off</span><span>{inr(invoice.roundOff)}</span></div>}
          <div className={s.legacyGrand}><span>GRAND TOTAL</span><span>{inr(invoice.total)}</span></div>
        </section>

        <p className={s.legacyWords}>IN WORDS Rs. {convertAmountToWords(invoice.total)} only</p>
        <div className={s.dashRule} />
        <div className={s.legacyCheque}>{invoice.terms?.chequeInstruction || 'NOTE: PLEASE ISSUE CHEQUE IN FAVOUR OF ARYAN EXPRESS SERVICE'}</div>
        <div className={s.legacySignature}>
          <div><strong>Checked By</strong><br/>{invoice.terms?.checkedBy || 'E. & O.E.'}</div>
          <div className={s.signatory}>For {invoice.seller.name}<br/><br/><br/>Authorised Signatory</div>
        </div>
        <div className={s.legacyBottom}>
          <span>PAN No: {invoice.seller.gstin ? invoice.seller.gstin.slice(2, 12) : ''}</span>
          <span>Place of Supply: {invoice.billTo.state || ''}</span>
        </div>
        <div className={s.dotRule} />
      </article>
    </>
  );
}
