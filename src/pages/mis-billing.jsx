import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';

import { authenticatedFetch } from '../lib/supabaseClient';
import InvoiceDocument from '../components/InvoiceDocument';
import WalkinBills from '../components/WalkinBills';
import { ZONES, classifyZone, computeTotals, toPaise } from '../lib/misBilling';
import {
  BRUKER_TEMPLATE,
  DEFAULT_SERIES_PRODUCTS,
  PRODUCTS,
  SERIES_LABELS,
  priceFreight,
  DEFAULT_FUEL_SURCHARGE_PCT,
  EXPLICIT_FUEL_POLICY_VERSION,
} from '../lib/misRatePlans';
import {
  CONTRACT_ZONES,
  DEFAULT_CONTRACT_ZONE_POLICY,
} from '../lib/misContractZones.mjs';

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

const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );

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
  invoicePrefix: 'AN',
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
  fuelSurchargePct: DEFAULT_FUEL_SURCHARGE_PCT,
  fuelPolicyVersion: EXPLICIT_FUEL_POLICY_VERSION,
  minCharge: 0,
  products: {},
  seriesProducts: {},
  zonePolicy: { version: 1 },
});

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

const ICONS = {
  invoices: (
    <svg {...iconProps}><path d="M7 3h8l4 4v14H7z" /><path d="M15 3v4h4" /><path d="M10 12h6M10 16h6" /></svg>
  ),
  new: (
    <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>
  ),
  walkin: (
    <svg {...iconProps}><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>
  ),
  rates: (
    <svg {...iconProps}><path d="M3 12 12 3h8v8l-9 9z" /><circle cx="15.5" cy="8.5" r="1.2" /></svg>
  ),
  profile: (
    <svg {...iconProps}><path d="M4 21V7l8-4 8 4v14" /><path d="M9 21v-6h6v6M9 10h.01M15 10h.01" /></svg>
  ),
};

const TABS = [
  {
    key: 'invoices',
    label: 'Invoices',
    group: 'Billing',
    title: 'Invoices',
    desc: 'Every bill raised from your MIS consignments, newest first. Open one to print, export or cancel it.',
  },
  {
    key: 'new',
    label: 'New invoice',
    group: 'Billing',
    title: 'New invoice',
    desc: 'Pick a client and a booking period. The bill is built from their consignments using their rate card.',
  },
  {
    key: 'walkin',
    label: 'Quick bills',
    group: 'Billing',
    title: 'Quick bills',
    desc: 'Walk-in and one-off bills without a client rate card.',
  },
  {
    key: 'rates',
    label: 'Rate cards',
    group: 'Setup',
    title: 'Rate cards',
    desc: 'Weight slabs by destination zone, fuel surcharge and GST for each client.',
  },
  {
    key: 'profile',
    label: 'Billing profile',
    group: 'Setup',
    title: 'Billing profile',
    desc: 'The seller details printed at the top of every bill.',
  },
];

/* ---------------------------------------------------------
   Page
   --------------------------------------------------------- */

export default function MisBillingPage() {
  const [tab, setTab] = useState('invoices');
  const [openInvoiceId, setOpenInvoiceId] = useState('');
  const [billingSidebarCollapsed, setBillingSidebarCollapsed] = useState(false);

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

  useEffect(() => {
    try {
      setBillingSidebarCollapsed(
        window.localStorage.getItem('misBillingSidebarCollapsed') === 'true'
      );
    } catch (error) {
      console.error('Unable to load MIS billing sidebar preference:', error);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'misBillingSidebarCollapsed',
        String(billingSidebarCollapsed)
      );
    } catch (error) {
      console.error('Unable to save MIS billing sidebar preference:', error);
    }
  }, [billingSidebarCollapsed]);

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
  const ratedCount = clients.filter((c) => isRated(c.card)).length;
  const activeTab = TABS.find((item) => item.key === tab) || TABS[0];

  return (
    <>
      <Head>
        <title>MIS billing — easyOp</title>
      </Head>

      <div className={s.standalone}>
        <header className={s.topbar}>
          <Link href="/" className={s.brand}>
            <span className={s.brandMark}>eO</span>
            <span className={s.brandText}>
              easyOp<i aria-hidden="true" /><span>MIS billing</span>
            </span>
          </Link>
          <Link href="/" className={s.backLink}>
            <span aria-hidden="true">←</span>
            Dashboard
          </Link>
        </header>

        <main
          className={`${s.workspace} ${billingSidebarCollapsed ? s.workspaceCollapsed : ''}`}
        >
          <aside
            className={`${s.sidebar} ${billingSidebarCollapsed ? s.sidebarCollapsed : ''}`}
            aria-label="MIS billing navigation"
          >
            <div className={s.sidebarHeader}>
              <div className={s.sidebarLabel}>BILLING WORKSPACE</div>
              <button
                type="button"
                className={s.sidebarCollapse}
                onClick={() => setBillingSidebarCollapsed((collapsed) => !collapsed)}
                aria-label={billingSidebarCollapsed ? 'Expand billing sidebar' : 'Collapse billing sidebar'}
                title={billingSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <span aria-hidden="true">{billingSidebarCollapsed ? '›' : '‹'}</span>
              </button>
            </div>
            <nav className={s.sidebarNav}>
              {TABS.map((item, index) => (
                <React.Fragment key={item.key}>
                  {item.group !== TABS[index - 1]?.group && (
                    <div className={s.sidebarGroup}>{item.group.toUpperCase()}</div>
                  )}
                  <button
                    type="button"
                    className={`${s.sidebarItem} ${tab === item.key ? s.sidebarItemActive : ''}`}
                    onClick={() => switchTab(item.key)}
                    aria-current={tab === item.key ? 'page' : undefined}
                    title={item.label}
                  >
                    <span className={s.sidebarIcon} aria-hidden="true">
                      {ICONS[item.key]}
                    </span>
                    <span className={s.sidebarItemText}>{item.label}</span>
                  </button>
                </React.Fragment>
              ))}
            </nav>

            <div className={s.sidebarFoot}>
              <strong>
                {ratedCount} of {clients.length} clients rated
              </strong>
              Clients need a rate card before they can be invoiced.
            </div>
          </aside>

          <div className={s.page}>
            <header className={s.header}>
              <div className={s.eyebrow}>COURIER BILLING</div>
              <h1>{activeTab.title}</h1>
              <p>{activeTab.desc}</p>
            </header>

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

                {tab === 'walkin' && (
                  <WalkinBills
                    profile={profile}
                    onError={reportError}
                    onNotice={setNotice}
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
        </main>
      </div>
    </>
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
          Zones are worked out from where you book from: Local is the same city or
          postcode area, Regional is the same state, Zonal covers the North East,
          J&amp;K, Ladakh and islands, Metro is a listed metro city, and all other
          destinations are Rest of India. Set your metro cities below.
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

const clone = (value) => JSON.parse(JSON.stringify(value));

const isRated = (card) =>
  Boolean(card) &&
  Object.values(card.products || {}).some(
    (plan) => Object.keys(plan?.rates || {}).length
  );

function RateCardsTab({ clients, onSaved, onError }) {
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState(emptyCard());
  const [productKey, setProductKey] = useState('doc_normal');
  const [busy, setBusy] = useState(false);

  const selected = clients.find((c) => c.id === selectedId);
  const def = PRODUCTS[productKey];
  const plan = form.products?.[productKey] || {};
  const isSlab = def.method === 'slab';
  const sixZone = form.zonePolicy?.version === 2;
  const visibleZones = sixZone ? CONTRACT_ZONES : ZONES;

  const updateZonePolicy = (change) =>
    setForm((current) => ({
      ...current,
      zonePolicy: {
        ...current.zonePolicy,
        ...change,
      },
    }));

  const coverageList = (key, label) => (
    <label className={`${s.field} ${s.wide}`}>
      {label}
      <textarea
        value={(form.zonePolicy?.[key] || []).join('\n')}
        onChange={(event) =>
          updateZonePolicy({
            [key]: event.target.value
              .split('\n')
              .map((value) => value.trim())
              .filter(Boolean),
          })
        }
      />
    </label>
  );

  const choose = (client) => {
    setSelectedId(client.id);
    setForm({ ...emptyCard(), ...clone(client.card || {}) });
  };

  const set = (key) => (event) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  const updatePlan = (change) =>
    setForm((f) => ({
      ...f,
      products: {
        ...f.products,
        [productKey]: { ...(f.products?.[productKey] || {}), ...change },
      },
    }));

  const setRate = (zone, field) => (event) =>
    updatePlan({
      rates: {
        ...(plan.rates || {}),
        [zone]: { ...(plan.rates?.[zone] || {}), [field]: event.target.value },
      },
    });

  const setSeries = (letter) => (event) =>
    setForm((f) => ({
      ...f,
      seriesProducts: { ...f.seriesProducts, [letter]: event.target.value },
    }));

  const copyFrom = (sourceId) => {
    const source = clients.find((c) => c.id === sourceId);

    if (source?.card) {
      setForm((f) => ({
        ...f,
        products: clone(source.card.products || {}),
        seriesProducts: clone(source.card.seriesProducts || {}),
        fuelSurchargePct: source.card.fuelSurchargePct,
        minCharge: source.card.minCharge,
        zonePolicy: clone(source.card.zonePolicy || { version: 1 }),
      }));
    }
  };

  const useBrukerTemplate = () => {
    if (form.zonePolicy?.version === 2) {
      onError(
        new Error(
          'The existing Bruker template uses legacy zones. Enter separately approved Regional and Within Zone rates for this six-zone card.'
        )
      );
      return;
    }

    setForm((current) => ({
      ...current,
      products: clone(BRUKER_TEMPLATE.products),
      fuelSurchargePct: BRUKER_TEMPLATE.fuelSurchargePct,
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);

    try {
      const result = await requestJson(
        '/api/mis/billing/rate-cards',
        sendJson('PUT', {
          ...form,
          clientId: selectedId,
          fuelPolicyVersion: EXPLICIT_FUEL_POLICY_VERSION,
        })
      );

      onSaved(selectedId, result.card);
      setForm({ ...emptyCard(), ...clone(result.card) });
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
          const rated = isRated(client.card);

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
              Each client can have several products. Fill only the ones in their contract.
              A blank zone means you don&apos;t serve it for that product, so those
              consignments are listed as unrated instead of billed.
            </p>

            <section className={s.card}>
              <h2>Contract destination coverage</h2>

              {!sixZone ? (
                <>
                  <p className={s.hint}>
                    This card uses legacy same-state classification. Enable
                    six-zone coverage to price Regional and Within Zone
                    separately. Existing same-state rates will be retained
                    but will not be automatically assigned to the new zones.
                  </p>

                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() => {
                      const confirmed = window.confirm(
                        'Switch this card to six-zone coverage? You must enter separate Regional and Within Zone rates. Issued invoices will not change.'
                      );

                      if (!confirmed) return;

                      setForm((current) => ({
                        ...current,
                        zonePolicy: clone(
                          DEFAULT_CONTRACT_ZONE_POLICY
                        ),
                      }));
                    }}
                  >
                    Enable six-zone coverage
                  </button>
                </>
              ) : (
                <>
                  <p className={s.warn}>
                    Enter separate Regional and Within Zone rates below.
                    Legacy same-state rates are not used by this coverage
                    model.
                  </p>

                  <div className={s.grid}>
                    {coverageList(
                      'localCities',
                      'Local cities — one per line'
                    )}
                    {coverageList(
                      'regionalCities',
                      'Regional cities — one per line'
                    )}
                    {coverageList(
                      'withinZoneCities',
                      'Within Zone cities — one per line'
                    )}
                    {coverageList(
                      'withinZoneStates',
                      'Within Zone states — one per line'
                    )}

                    <label className={`${s.field} ${s.wide}`}>
                      Exact-PIN exceptions — one PIN,zone pair per line
                      <textarea
                        placeholder="Use zone keys: local, regional, within_zone, special, metro, roi"
                        value={Object.entries(
                          form.zonePolicy.pincodeZones || {}
                        )
                          .map(([pin, zone]) => `${pin},${zone}`)
                          .join('\n')}
                        onChange={(event) => {
                          const entries = event.target.value
                            .split('\n')
                            .filter((line) => line.trim())
                            .map((line) => {
                              const [pin = '', ...rest] =
                                line.split(',');
                              return [
                                pin.trim(),
                                rest.join(',').trim(),
                              ];
                            });

                          updateZonePolicy({
                            pincodeZones: Object.fromEntries(entries),
                          });
                        }}
                      />
                    </label>
                  </div>

                  <p className={s.hint}>
                    Exact-PIN exceptions take priority over city names.
                    Unlisted Maharashtra destinations require coverage
                    review. Metro cities remain configured in the billing
                    profile.
                  </p>
                </>
              )}
            </section>

            <nav className={s.tabs} aria-label="Products">
              {Object.entries(PRODUCTS).map(([key, product]) => (
                <button
                  key={key}
                  type="button"
                  className={`${s.tab} ${key === productKey ? s.tabActive : ''}`}
                  onClick={() => setProductKey(key)}
                >
                  {product.label}
                  {Object.keys(form.products?.[key]?.rates || {}).length ? ' ●' : ''}
                </button>
              ))}
            </nav>

            <p className={s.hint}>
              {isSlab
                ? 'Documents are billed by slab. Weight rounds up to the next slab, so with 0.5 kg slabs 3.2 kg bills as 3.5 kg.'
                : 'Cargo is billed per kg. Weight rounds up to the next whole kg (14.3 kg and 14.5 kg both bill as 15 kg) and never below the minimum chargeable weight.'}
            </p>

            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Zone</th>
                    {isSlab ? (
                      <>
                        <th className={s.num}>First slab (₹)</th>
                        <th className={s.num}>Each extra slab (₹)</th>
                      </>
                    ) : (
                      <th className={s.num}>Rate per kg (₹)</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleZones.map(({ key, label }) => (
                    <tr key={key}>
                      <td>{label}</td>
                      {(isSlab ? ['first', 'extra'] : ['perKg']).map((field) => (
                        <td key={field} className={s.num}>
                          <input
                            className={`${s.rateInput} ${s.field}`}
                            style={{ padding: '6px 8px', display: 'inline-block' }}
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`${def.label} ${label} ${field}`}
                            value={plan.rates?.[key]?.[field] ?? ''}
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
              {isSlab ? (
                <label className={s.field}>
                  Slab size (kg)
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={plan.slabKg ?? def.slabKg}
                    onChange={(e) => updatePlan({ slabKg: e.target.value })}
                  />
                </label>
              ) : (
                <label className={s.field}>
                  Minimum chargeable weight (kg)
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={plan.minKg ?? def.minKg}
                    onChange={(e) => updatePlan({ minKg: e.target.value })}
                  />
                </label>
              )}
            </div>
          </section>

          <section className={s.card}>
            <h2>Series and charges</h2>
            <p className={s.hint}>
              The first letter of a consignment number decides which product it is billed
              under. You can still change the product on any line before creating the invoice.
            </p>
            <div className={s.grid}>
              {Object.entries(SERIES_LABELS).map(([letter, label]) => (
                <label key={letter} className={s.field}>
                  {label}
                  <select
                    value={form.seriesProducts?.[letter] || DEFAULT_SERIES_PRODUCTS[letter]}
                    onChange={setSeries(letter)}
                  >
                    {Object.entries(PRODUCTS).map(([key, product]) => (
                      <option key={key} value={key}>{product.label}</option>
                    ))}
                  </select>
                </label>
              ))}
              <label className={s.field}>
                Fuel surcharge (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  required
                  value={
                    form.fuelSurchargePct ??
                    DEFAULT_FUEL_SURCHARGE_PCT
                  }
                  onChange={set('fuelSurchargePct')}
                />
              </label>
              <label className={s.field}>
                Minimum charge per consignment (₹)
                <input type="number" min="0" step="0.01" value={form.minCharge ?? 0} onChange={set('minCharge')} />
              </label>
            </div>
            <p className={s.hint} style={{ marginTop: 10 }}>
              New rate cards default to 30%. Enter the percentage agreed in the contract, or enter 0 for no fuel surcharge. Fuel is calculated on freight only and is selected per consignment during invoice preparation.
            </p>
          </section>

          <section className={s.card}>
            <h2>Bill-to details</h2>
            <p className={s.hint}>
              MIS invoices use CGST and SGST at half of the configured GST rate each. Bill-to state is kept for the invoice address.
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

            <button type="button" className={s.secondary} onClick={useBrukerTemplate}>
              Fill with Bruker contract rates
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
  const [invoiceDate, setInvoiceDate] = useState('');
  const [excluded, setExcluded] = useState([]);
  const [manualLines, setManualLines] = useState([]);
  const [manual, setManual] = useState({
    courierProvider: 'Blue Dart', consignmentNo: '', bookingDate: defaults.from,
    recipientName: '', destinationCity: '', destinationState: '',
    destinationPincode: '', weightKg: '', referenceNo: '', product: '',
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');

  const ratedClients = clients.filter((c) => isRated(c.card));

  // One calculation for page and server: the same computeTotals the API
  // uses, working in whole paise, so the preview never differs from the
  // saved invoice by a paisa.
  const calculateTotals = (lines, source) => {
    const t = computeTotals(
      lines.map((line) => ({
        freightPaise: toPaise(line.freight || 0),
        odaPaise: toPaise(line.oda || 0),
        riskPaise: toPaise(line.riskSurcharge || 0),
        miscPaise: toPaise(line.misc || 0),
        fuelApplicable: Boolean(line.fuelApplicable),
        fuelPct: source.fuelSurchargePct,
      })),
      {
        fuelPct: source.fuelSurchargePct,
        gstRate: source.gstRate,
        supplyType: source.supplyType,
      }
    );
    const r = (paise) => paise / 100;

    return {
      freight: r(t.freight),
      otherCharges: r(t.otherCharges),
      fuelSurcharge: r(t.fuel),
      taxableValue: r(t.taxable),
      cgst: r(t.cgst),
      sgst: r(t.sgst),
      igst: r(t.igst),
      roundOff: r(t.roundOff),
      total: r(t.total),
    };
  };

  const updateLine = (lineKey, field, value) => {
    setPreview((current) => {
      if (!current) return current;
      const lines = current.lines.map((line) => {
        if (line.lineKey !== lineKey) return line;
        const updated = { ...line, [field]: field === 'fuelApplicable' ? Boolean(value) : value };
        if (field === 'freight') updated.freightOverride = true;
        if (['weightKg', 'destinationCity', 'destinationState', 'destinationPincode', 'product'].includes(field) && !line.freightOverride) {
          const zone = classifyZone(
            { city: updated.destinationCity, state: updated.destinationState, pincode: updated.destinationPincode },
            { city: current.pricing.originCity, state: current.pricing.originState, pincode: current.pricing.originPincode },
            current.pricing.metroCities,
            current.pricing.card.zonePolicy
          );
          const { freightPaise: paise } = priceFreight(
            current.pricing.card,
            { product: updated.product, consignmentNo: updated.consignmentNo },
            zone,
            updated.weightKg
          );
          updated.zone = zone;
          updated.pricingError = !zone
            ? 'Destination coverage needs review.'
            : paise === null
              ? 'No applicable rate on this contract.'
              : '';

          if (!updated.pricingError) {
            updated.freight = paise / 100;
          }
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
      // Default the invoice date to the end of the billing period (or
      // today if the period is still running). It stays editable.
      setInvoiceDate((current) => current || (to < todayIso() ? to : todayIso()));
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
        clientId, from, to, invoiceDate, excludeIds: excluded, manualLines,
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
          <label className={s.field}>Booked from<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreview(null); setInvoiceDate(''); }} /></label>
          <label className={s.field}>Booked to<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreview(null); setInvoiceDate(''); }} /></label>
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
            <label className={s.field}>Rate as
              <select value={manual.product} onChange={(e) => setManual({ ...manual, product: e.target.value })}>
                <option value="">Card default</option>
                {Object.entries(PRODUCTS).map(([key, product]) => <option key={key} value={key}>{product.label}</option>)}
              </select>
            </label>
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
          <p className={s.hint}>{shortDate(from)} to {shortDate(to)} · {preview.supplyType === 'inter' ? 'IGST (inter-state supply)' : 'CGST + SGST (same-state supply)'} · Fuel surcharge {preview.fuelSurchargePct}% (select per consignment) · GST {preview.gstRate}%</p>
          <div className={s.stats}><div className={s.stat}><strong>{preview.lines.length}</strong><span>Consignments</span></div><div className={s.stat}><strong>{preview.counts.alreadyBilled}</strong><span>Already billed</span></div><div className={s.stat}><strong>{preview.counts.unrated}</strong><span>Unable to price</span></div><div className={s.stat}><strong>{preview.counts.unmapped}</strong><span>Unmapped DTDC</span></div></div>
          {preview.unrated.length > 0 && <div className={s.warn}>{preview.unrated.length} DTDC shipment(s) could not be priced and are excluded from this invoice.</div>}
          <label style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '12px 0', fontSize: 13, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={preview.lines.length > 0 && preview.lines.every((line) => line.fuelApplicable)}
              disabled={Number(preview.fuelSurchargePct) === 0}
              onChange={(e) => {
                const enabled = e.target.checked;
                setPreview((current) => {
                  const lines = current.lines.map((line) => ({ ...line, fuelApplicable: enabled }));
                  return { ...current, lines, totals: calculateTotals(lines, current) };
                });
              }}
            />
            Charge this client {preview.fuelSurchargePct}% fuel surcharge on all consignments in this invoice
          </label>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>#</th><th>Consignment</th><th>Provider</th><th>Product</th><th>Date</th><th>Recipient</th><th>Destination</th><th>State</th><th>PIN</th><th>Weight</th><th>Freight</th><th>Reference no.</th><th>ODA</th><th>RS</th><th>Misc</th><th>Fuel {preview.fuelSurchargePct}%</th></tr></thead>
              <tbody>{preview.lines.map((line, i) => (
                <tr key={line.lineKey}>
                  <td>{i + 1}</td>
                  <td><input aria-label="Consignment number" value={line.consignmentNo} onChange={(e) => updateLine(line.lineKey, 'consignmentNo', e.target.value)} /></td>
                  <td><input aria-label="Courier provider" value={line.courierProvider || 'DTDC'} onChange={(e) => updateLine(line.lineKey, 'courierProvider', e.target.value)} /></td>
                  <td>
                    <select aria-label="Rate product" value={line.product || ''} onChange={(e) => updateLine(line.lineKey, 'product', e.target.value)}>
                      {Object.entries(PRODUCTS).map(([key, product]) => <option key={key} value={key}>{product.label}</option>)}
                    </select>
                  </td>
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
                  <td><input type="checkbox" aria-label={`Apply fuel surcharge to ${line.consignmentNo}`} checked={Boolean(line.fuelApplicable)} disabled={Number(preview.fuelSurchargePct) === 0} onChange={(e) => updateLine(line.lineKey, 'fuelApplicable', e.target.checked)} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {preview.lines.some((line) => line.pricingError) && (
            <div className={s.warn} role="alert">
              <strong>Resolve pricing exceptions before issuing:</strong>
              <ul>
                {preview.lines
                  .filter((line) => line.pricingError)
                  .map((line) => (
                    <li key={line.lineKey}>
                      {line.consignmentNo}: {line.pricingError}
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <p className={s.hint}>All shipment rows are editable before invoice creation. Changing weight or destination recalculates freight using the selected client's DTDC rate card unless you manually override freight.</p>
          <div className={s.totals}>
            <div><span>Freight</span><span>{inr(t.freight)}</span></div>
            <div><span>ODA + RS + Misc</span><span>{inr(t.otherCharges)}</span></div>
            <div><span>Fuel surcharge</span><span>{inr(t.fuelSurcharge)}</span></div>
            <div><span>Taxable value</span><span>{inr(t.taxableValue)}</span></div>
            {preview.supplyType === 'inter'
              ? <div><span>IGST ({preview.gstRate}%)</span><span>{inr(t.igst)}</span></div>
              : <><div><span>CGST ({preview.gstRate / 2}%)</span><span>{inr(t.cgst)}</span></div><div><span>SGST ({preview.gstRate / 2}%)</span><span>{inr(t.sgst)}</span></div></>}
            <div><span>Round off</span><span>{inr(t.roundOff)}</span></div><div className={s.grand}><span>Grand total</span><span>₹ {inr(t.total)}</span></div>
          </div>
          <div className={s.grid} style={{ marginTop: 16, maxWidth: 520 }}>
            <label className={s.field}>Invoice date
              <input type="date" value={invoiceDate} min={to} max={todayIso()} onChange={(e) => setInvoiceDate(e.target.value)} />
            </label>
          </div>
          {preview.lastInvoiceDate && invoiceDate && invoiceDate < preview.lastInvoiceDate && (
            <div className={s.warn} role="status">
              The latest invoice is dated {shortDate(preview.lastInvoiceDate)}. This one will carry a later number but an earlier date. Your accountant may want dates to follow the number series.
            </div>
          )}
          <div className={s.actions}><button className={s.primary} disabled={Boolean(busy) || !invoiceDate || invoiceDate > todayIso() || invoiceDate < to || !preview.lines.length || preview.lines.some((line) => line.pricingError)} onClick={create}>{busy === 'create' ? 'Creating…' : `Create invoice (${preview.lines.length} consignments)`}</button></div>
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
  const [query, setQuery] = useState('');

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
      <section className={`${s.card} ${s.empty}`}>
        <div className={s.emptyIcon} aria-hidden="true">{ICONS.invoices}</div>
        <h2>No invoices yet</h2>
        <p className={s.hint}>
          Set your billing profile and a client&apos;s rate card, then create your first
          invoice from <strong>New invoice</strong>.
        </p>
      </section>
    );
  }

  const issued = invoices.filter((inv) => inv.status !== 'cancelled');
  const billed = issued.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const consignments = issued.reduce((sum, inv) => sum + (Number(inv.consignmentCount) || 0), 0);
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? invoices.filter((inv) =>
        `${inv.invoiceNo} ${inv.clientName}`.toLowerCase().includes(needle)
      )
    : invoices;
  const initials = (name = '') =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '—';

  return (
    <>
      <div className={s.stats}>
        <div className={`${s.stat} ${s.statAccent}`}><strong>₹ {inr(billed)}</strong><span>Total billed</span></div>
        <div className={s.stat}><strong>{issued.length}</strong><span>Issued invoices</span></div>
        <div className={s.stat}><strong>{consignments}</strong><span>Consignments billed</span></div>
        <div className={s.stat}><strong>{invoices.length - issued.length}</strong><span>Cancelled</span></div>
      </div>

      <section className={s.card}>
        <div className={s.toolbar}>
          <h2>All invoices</h2>
          <input
            className={s.search}
            type="search"
            placeholder="Search invoice or client"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search invoices"
          />
        </div>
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
              {visible.map((inv) => (
                <tr key={inv.id} className={s.rowLink} onClick={() => onOpen(inv.id)}>
                  <td><span className={s.invNo}>{inv.invoiceNo}</span></td>
                  <td className={s.muted}>{shortDate(inv.invoiceDate)}</td>
                  <td>
                    <span className={s.clientCell}>
                      <span className={s.avatar} aria-hidden="true">{initials(inv.clientName)}</span>
                      <span>{inv.clientName}</span>
                    </span>
                  </td>
                  <td className={s.muted}>{shortDate(inv.periodFrom)} – {shortDate(inv.periodTo)}</td>
                  <td className={s.num}>{inv.consignmentCount}</td>
                  <td className={s.num}><strong>{inv.status === 'cancelled' ? '—' : inr(inv.total)}</strong></td>
                  <td>
                    <span className={`${s.badge} ${inv.status === 'cancelled' ? s.badgeCancelled : s.badgeOk}`}>
                      {inv.status === 'cancelled' ? 'Cancelled' : 'Issued'}
                    </span>
                  </td>
                </tr>
              ))}
              {!visible.length && (
                <tr><td colSpan={7} className={s.muted} style={{ textAlign: 'center', padding: 28 }}>No invoices match “{query}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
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

      <InvoiceDocument invoice={invoice} />
    </>
  );
}