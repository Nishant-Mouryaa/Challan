import React, { useState } from 'react';
import s from "../../styles/misBilling.module.css";
import { requestJson, sendJson } from "./shared";

export function ProfileTab({ profile, onSaved, onError }) {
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
