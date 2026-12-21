import React, { useState } from 'react';
import { ZONES } from "../../lib/misBilling";
import { BRUKER_TEMPLATE, DEFAULT_SERIES_PRODUCTS, PRODUCTS, SERIES_LABELS, DEFAULT_FUEL_SURCHARGE_PCT, EXPLICIT_FUEL_POLICY_VERSION } from "../../lib/misRatePlans";
import {
  CONTRACT_ZONES,
  DEFAULT_CONTRACT_ZONE_POLICY,
} from "../../lib/misContractZones.mjs";
import s from "../../styles/misBilling.module.css";
import { requestJson, sendJson, emptyCard } from "./shared";

const clone = (value) => JSON.parse(JSON.stringify(value));

export const isRated = (card) =>
  Boolean(card) &&
  Object.values(card.products || {}).some(
    (plan) => Object.keys(plan?.rates || {}).length
  );

export function RateCardsTab({ clients, onSaved, onError }) {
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
