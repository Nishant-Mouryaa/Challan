import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import PostBarcodeCamera from '../components/PostBarcodeCamera';
import { authenticatedFetch } from '../lib/supabaseClient';
import { parsePostNumber } from '../utils/indiaPost.mjs';
import { suggestClient } from '../utils/postReceipt.mjs';
import { readPostReceipt } from '../utils/readPostReceipt';
import { readPostPdf } from '../utils/readPostPdf';
import s from '../styles/misBilling.module.css';

const DRAFT = 'indiaPostDraft';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const FIELDS = [
  ['bookingDate', 'Booking date', 'date'], ['recipientName', 'Receiver', 'text'],
  ['address', 'Address', 'text'],
  ['pincode', 'PIN', 'text'], ['city', 'City', 'text'], ['state', 'State', 'text'],
  ['weightG', 'Weight (g)', 'number'],
];
const box = { width: '100%', padding: 8, border: '1px solid #ccd1d7', borderRadius: 6 };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 };

async function request(url, options) {
  const response = await authenticatedFetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
  return result;
}

export default function PostScanPage() {
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState('');
  const [rows, setRows] = useState([]);
  const [camera, setCamera] = useState(false);
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [aliases, setAliases] = useState([]);
  const [reading, setReading] = useState('');
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    try { setRows(JSON.parse(localStorage.getItem(DRAFT)) || []); } catch { /* no draft */ }
    setLoaded(true);
    request('/api/mis/clients?pageSize=200')
      .then((r) => setClients(r.clients))
      .catch((e) => setMessage(e.message));
    request('/api/mis/aliases?pageSize=200')
      .then((r) => setAliases(r.aliases))
      .catch(() => { /* client names are still used for suggestions */ });
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(DRAFT, JSON.stringify(rows)); } catch { /* storage full or blocked */ }
  }, [rows, loaded]);

  const add = useCallback((value) => {
    const number = parsePostNumber(value);
    if (!number) { setMessage(`${value} is not a valid India Post number.`); return false; }
    if (!clientId) { setMessage('Choose a client first.'); return false; }
    if (rowsRef.current.some((r) => r.number === number)) return true;
    const row = { number, clientId, bookingDate: today(), recipientName: '', pincode: '', city: '', state: '', weightG: '' };
    rowsRef.current = [row, ...rowsRef.current];
    setRows(rowsRef.current);
    setMessage(`Added ${number}.`);
    navigator.vibrate?.(80);
    return true;
  }, [clientId]);

  const merge = (found) => {
    const suggested = clientId || suggestClient(found, clients, aliases);
    setRows((list) => {
      const old = list.find((r) => r.number === found.number);
      const row = old ? { ...old } : { number: found.number, clientId: suggested, bookingDate: today() };
      // Keep anything already typed; fill only what is empty.
      FIELDS.forEach(([key]) => {
        const replaceable = !row[key] || (!old && key === 'bookingDate');
        row[key] = (replaceable && found[key]) || row[key] || '';
      });
      row.tariff = found.tariff;
      row.pinMismatch = found.pinMismatch;
      return old ? list.map((r) => (r === old ? row : r)) : [row, ...list];
    });
  };

  const readPdfs = async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    const failed = [];
    let count = 0;
    for (const file of files) {
      setReading(`Reading ${file.name}…`);
      try {
        const found = (await readPostPdf(file)).filter((r) => r.number);
        if (!found.length) failed.push(file.name);
        found.forEach(merge);
        count += found.length;
      } catch (e) { failed.push(`${file.name} (${e.message})`); }
    }
    setReading('');
    setMessage(`Read ${count} receipts from PDF.${failed.length ? ` Could not read: ${failed.join(', ')}` : ' Check them before saving.'}`);
  };

  const readPhotos = async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    const failed = [];
    for (const [i, file] of files.entries()) {
      setReading(`Reading photo ${i + 1} of ${files.length}…`);
      try {
        const found = await readPostReceipt(file);
        if (!found) { failed.push(file.name); continue; }
        merge(found);
      } catch (e) { failed.push(`${file.name} (${e.message})`); }
    }
    setReading('');
    setMessage(failed.length ? `Could not read: ${failed.join(', ')}. Retake closer and sharper.` : 'Details filled. Check them before saving.');
  };

  const change = (number, key, value) =>
    setRows((list) => list.map((r) => (r.number === number ? { ...r, [key]: value } : r)));

  const save = async () => {
    setBusy(true);
    try {
      const result = await request('/api/mis/shipments/post', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows }),
      });
      setRows([]);
      setMessage(`Saved ${result.saved.length}.${result.skipped.length ? ` Already recorded, not added: ${result.skipped.join(', ')}` : ''}`);
    } catch (e) { setMessage(e.message); }
    setBusy(false);
  };

  const clientSelect = (value, onChange, label) => (
    <select aria-label={label} style={box} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose client</option>
      {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  return (
    <MainLayout>
      <Head><title>Scan India Post</title></Head>
      <div className={s.page}>
        <header className={s.header}><h1>Scan India Post receipts</h1></header>
        <section className={s.card}>
          <div style={grid}>{clientSelect(clientId, setClientId, 'Client for new scans')}</div>
          <p className={s.hint}>Leave the client empty to pick it from the sender on each photo.</p>
          <p><label>Add receipt photos (fills all details) <input type="file" accept="image/*" multiple disabled={Boolean(reading)} onChange={readPhotos} /></label></p>
          <p><label>Add booking PDFs <input type="file" accept="application/pdf" multiple disabled={Boolean(reading)} onChange={readPdfs} /></label></p>
          <p role="status">{reading}</p>
          <p><button type="button" className={s.primary} disabled={!clientId} onClick={() => setCamera(!camera)}>{camera ? 'Stop camera' : 'Start camera'}</button></p>
          {camera && <PostBarcodeCamera onScan={add} />}
          <form onSubmit={(e) => { e.preventDefault(); if (add(typed)) setTyped(''); }} style={grid}>
            <input style={box} aria-label="Tracking number" placeholder="Or type the tracking number" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button type="submit" className={s.secondary}>Add number</button>
          </form>
          <p role="status" className={s.hint}>{message}</p>
        </section>
        {rows.map((row) => (
          <section key={row.number} className={s.card}>
            <strong>{row.number}</strong>
            {row.tariff && <span className={s.hint}> India Post charge ₹{row.tariff}</span>}
            {row.pinMismatch && <p role="alert">The two PIN codes read differently. Check the PIN.</p>}
            <div style={grid}>
              <label>Client{clientSelect(row.clientId, (v) => change(row.number, 'clientId', v), 'Client')}</label>
              {FIELDS.map(([key, label, type]) => (
                <label key={key}>{label}<input style={box} type={type} value={row[key]} onChange={(e) => change(row.number, key, e.target.value)} /></label>
              ))}
            </div>
            <p><button type="button" className={s.secondary} onClick={() => setRows((l) => l.filter((r) => r.number !== row.number))}>Remove</button></p>
          </section>
        ))}
        {rows.length > 0 && <button type="button" className={s.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : `Save ${rows.length} to MIS`}</button>}
      </div>
    </MainLayout>
  );
}
