import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import { parseBlueDartNumber } from '../utils/blueDart.mjs';
import { readBlueDartPhoto } from '../utils/readBlueDartPhoto';
import s from '../styles/misBilling.module.css';

const DRAFT = 'blueDartDraft';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
const fields = [
  ['bookingReference', 'Invoice / booking reference', 'text'], ['bookingDate', 'Booking date', 'date'], ['recipientName', 'Receiver', 'text'],
  ['contactName', 'Contact person', 'text'], ['recipientPhone', 'Contact phone', 'tel'],
  ['address', 'Address', 'text'], ['pincode', 'PIN', 'text'], ['city', 'City', 'text'],
  ['state', 'State', 'text'], ['weightKg', 'Actual weight (kg)', 'number'],
  ['lengthCm', 'Length (cm)', 'number'], ['widthCm', 'Width (cm)', 'number'], ['heightCm', 'Height (cm)', 'number'],
];
const box = { width: '100%', padding: 8, border: '1px solid #ccd1d7', borderRadius: 6 };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 };

async function request(url, options) {
  const response = await authenticatedFetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
  return result;
}

export default function BlueDartScanPage() {
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState('');
  const [rows, setRows] = useState([]);
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const rowsRef = useRef([]);
  const updateRows = (next) => { rowsRef.current = next; setRows(next); };

  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT));
      if (Array.isArray(draft)) { rowsRef.current = draft; setRows(draft); }
    } catch { /* no draft */ }
    setLoaded(true);
    request('/api/mis/clients?pageSize=200').then((r) => setClients(r.clients)).catch((e) => setMessage(e.message));
  }, []);
  useEffect(() => {
    if (loaded) try { localStorage.setItem(DRAFT, JSON.stringify(rows)); } catch { /* storage unavailable */ }
  }, [rows, loaded]);

  const merge = (found) => {
    const number = parseBlueDartNumber(found.number);
    if (!number) return false;
    const old = rowsRef.current.find((r) => r.number === number);
    const row = old ? { ...old } : { number, clientId, bookingDate: today() };
    // Rescanning the same AWB refreshes detected receiver details in the draft.
    const receiverKeys = new Set(['recipientName', 'contactName', 'recipientPhone', 'address', 'pincode', 'city', 'state']);
    fields.forEach(([key]) => { if (found[key] && (!row[key] || receiverKeys.has(key))) row[key] = found[key]; });
    fields.forEach(([key]) => { row[key] ||= ''; });
    updateRows(old ? rowsRef.current.map((r) => r === old ? row : r) : [row, ...rowsRef.current]);
    return true;
  };

  const readPhotos = async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    const failed = [];
    let count = 0;
    for (const [i, file] of files.entries()) {
      setReading('Reading photo ' + (i + 1) + ' of ' + files.length + '…');
      try {
        const found = await readBlueDartPhoto(file);
        if (merge(found)) {
          count++;
          if (found.quality?.warnings?.length) failed.push(file.name + ' (quality: ' + found.quality.warnings.join(', ') + ')');
        } else failed.push(file.name);
      } catch (e) { failed.push(file.name + ' (' + e.message + ')'); }
    }
    setReading('');
    setMessage('Read ' + count + ' photos. Check the details before saving.' +
      (failed.length ? ' Needs attention: ' + failed.join(', ') + '. Add the number manually or retake poor-quality photos.' : ''));
  };

  const change = (number, key, value) => updateRows(rowsRef.current.map((r) => r.number === number ? { ...r, [key]: value } : r));
  const save = async () => {
    setBusy(true);
    try {
      const result = await request('/api/mis/shipments/blue-dart', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: rowsRef.current }),
      });
      updateRows([]);
      setMessage('Saved ' + result.saved.length + '.' + (result.skipped.length ? ' Already recorded: ' + result.skipped.join(', ') : ''));
    } catch (e) { setMessage(e.message); }
    setBusy(false);
  };
  const clientSelect = (value, onChange, label) => (
    <select aria-label={label} style={box} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose client</option>
      {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  return <MainLayout>
    <Head><title>Scan Blue Dart</title></Head>
    <div className={s.page}>
      <header className={s.header}><h1>Scan Blue Dart shipments</h1></header>
      <section className={s.card}>
        <label>Client for new scans{clientSelect(clientId, setClientId, 'Client for new scans')}</label>
        <p className={s.hint}>Upload shipment photos to read the AWB and visible details. Hold the phone directly above the label, fill the frame, avoid glare/shadows, and keep it well lit and in focus. Review actual weight and dimensions before saving. Rescanning an AWB refreshes detected receiver fields. Handwriting may need correction.</p>
        <p><label>Add shipment photos <input type="file" accept="image/*" multiple disabled={Boolean(reading) || busy} onChange={readPhotos} /></label></p>
        <p role="status">{reading}</p>
        <form style={grid} onSubmit={(e) => {
          e.preventDefault();
          if (merge({ number: typed })) { setTyped(''); setMessage('Number added.'); }
          else setMessage('Enter an 8 to 15 digit Blue Dart AWB.');
        }}>
          <input style={box} aria-label="Tracking number" placeholder="Or type the AWB" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button className={s.secondary} disabled={busy || Boolean(reading)}>Add number</button>
        </form>
        <p role="status" className={s.hint}>{message}</p>
      </section>
      {rows.map((row) => <section key={row.number} className={s.card}>
        <strong>{row.number}</strong>
        <div style={grid}>
          <label>Client{clientSelect(row.clientId, (v) => change(row.number, 'clientId', v), 'Client')}</label>
          {fields.map(([key, label, type]) => <label key={key}>{label}
            <input style={box} type={type} min={type === 'number' ? '0.0001' : undefined}
              step={type === 'number' ? 'any' : undefined} value={row[key] || ''}
              onChange={(e) => change(row.number, key, e.target.value)} />
          </label>)}
        </div>
        <p><button type="button" className={s.secondary} disabled={busy || Boolean(reading)}
          onClick={() => updateRows(rowsRef.current.filter((r) => r.number !== row.number))}>Remove</button></p>
      </section>)}
      {rows.length > 0 && <button type="button" className={s.primary}
        disabled={busy || Boolean(reading) || rows.some((r) => !r.clientId || !r.bookingDate)}
        onClick={save}>{busy ? 'Saving…' : 'Save ' + rows.length + ' to MIS'}</button>}
    </div>
  </MainLayout>;
}
