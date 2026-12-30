import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import { readWeightMisPdf } from '../utils/readWeightMisPdf';
import { calculateWeightMis, validateWeightMisReport, WEIGHT_MIS_DEFAULTS, weightMisTotals } from '../utils/weightMis.mjs';
import { buildWeightMisWorkbook } from '../utils/weightMisWorkbook.mjs';
import { billingPeriod } from '../utils/weightBillingPeriods.mjs';
import { todayIso } from '../utils/weightSheet';
import s from '../styles/weightMis.module.css';

const emptyBox = () => ({ actual: '', l: '', w: '', h: '', chargeable: '', notes: '' });
const emptySheet = () => ({ location: '', client: '', date: '', tracking: '', ...WEIGHT_MIS_DEFAULTS, rows: [emptyBox()] });
const format = (n) => n == null ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

async function request(url, options) {
  const response = await authenticatedFetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request failed.');
  return result;
}

export default function WeightMisPage() {
  const [title, setTitle] = useState('Weight MIS report');
  const [sheets, setSheets] = useState([]);
  const [id, setId] = useState('');
  const [saved, setSaved] = useState([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [listError, setListError] = useState('');
  const [listLoading, setListLoading] = useState(false);
  const [clients, setClients] = useState([]);
  const [clientError, setClientError] = useState('');
  const [clientId, setClientId] = useState('');
  const [cycleDay, setCycleDay] = useState('');
  const [month, setMonth] = useState('');
  const selectedClient = clients.find((c) => String(c.id) === clientId);
  let period = null;
  try { period = billingPeriod(month, cycleDay); } catch { /* incomplete selection */ }

  const refresh = async () => {
    setListLoading(true);
    setListError('');
    try {
      const result = await request('/api/weight-mis');
      setSaved(result.reports || []);
    } catch (e) {
      setListError(e.message);
    } finally {
      setListLoading(false);
    }
  };
  useEffect(() => {
    refresh();
    setMonth(todayIso().slice(0, 7));
    request('/api/weight-sheet-clients').then(setClients).catch((e) => setClientError(e.message));
  }, []);

  const saveCycle = async () => {
    if (!selectedClient || !period) return;
    setBusy('Saving billing cycle');
    try {
      const { day } = await request('/api/weight-mis/source', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, day: cycleDay }),
      });
      setClients((list) => list.map((c) => String(c.id) === clientId ? { ...c, weightBillingCycleDay: String(day) } : c));
      setNotice('Client billing cycle saved.');
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };

  const generate = async () => {
    if (!selectedClient || !period || String(selectedClient.weightBillingCycleDay) !== cycleDay) return;
    if (sheets.length && !window.confirm('Replace the current working report with the selected billing period?')) return;
    setBusy('Generating report');
    try {
      const result = await request('/api/weight-mis/source?clientId=' + encodeURIComponent(clientId) + '&month=' + month);
      if (!result.sheets.length) {
        setNotice('No saved weight sheets for this client and billing period.');
      } else {
        setId('');
        setTitle(result.clientName + ' Weight MIS ' + result.period.start + ' to ' + result.period.end);
        setSheets(result.sheets);
        setNotice('Generated ' + result.sheets.length + ' shipment sheet(s). Review, save or download the report.');
      }
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };

  const updateSheet = (index, changes) => setSheets((list) => list.map((sheet, i) => i === index ? { ...sheet, ...changes } : sheet));
  const updateRow = (si, ri, key, value) => setSheets((list) => list.map((sheet, i) => i !== si ? sheet : {
    ...sheet, rows: sheet.rows.map((row, j) => j === ri ? { ...row, [key]: value } : row),
  }));

  const upload = async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    const imported = [];
    const errors = [];
    setNotice('');
    for (const file of files) {
      try {
        const result = await readWeightMisPdf(file, (message) => setBusy(file.name + ' · ' + message));
        const unread = result.filter((sheet) => !sheet.rows.length).map((sheet) => sheet.page);
        if (unread.length) errors.push(file.name + ': No box rows detected on page(s) ' + unread.join(', ') + '. Enter them manually or download the saved sheet again.');
        imported.push(...result.map((sheet) => ({ ...sheet, rows: sheet.rows.length ? sheet.rows : [emptyBox()] })));
      } catch (e) { errors.push(file.name + ': ' + e.message); }
    }
    setSheets((list) => [...list, ...imported]);
    if (!sheets.length && imported[0]?.client) setTitle(imported[0].client + ' Weight MIS');
    setBusy('');
    setNotice('Imported ' + imported.length + ' page(s). Review the fields and rates before exporting.' +
      (errors.length ? ' ' + errors.join(' · ') : ''));
  };

  const exportExcel = async () => {
    setBusy('Preparing Excel');
    try {
      const report = validateWeightMisReport({ title, sheets }, { allowMissingMetadata: true });
      const mod = await import('exceljs/dist/exceljs.min.js');
      const book = buildWeightMisWorkbook(mod.default || mod, report.sheets);
      const buffer = await book.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = (report.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'Weight MIS') + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Excel export generated.');
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };

  const save = async () => {
    setBusy('Saving');
    try {
      const report = validateWeightMisReport({ title, sheets }, { draft: true });
      const result = await request('/api/weight-mis' + (id ? '?id=' + id : ''), {
        method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report),
      });
      setId(result.report.id);
      await refresh();
      setNotice('Report saved.');
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };
  const load = async (reportId) => {
    if (sheets.length && !window.confirm('Replace the current working report with the saved report?')) return;
    setBusy('Loading');
    try {
      const { report } = await request('/api/weight-mis?id=' + reportId);
      setId(report.id); setTitle(report.title); setSheets(report.sheets); setNotice('Report loaded.');
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };
  const removeSaved = async (reportId) => {
    if (!window.confirm('Delete this saved report?')) return;
    setBusy('Deleting');
    try {
      await request('/api/weight-mis?id=' + reportId, { method: 'DELETE' });
      if (id === reportId) setId('');
      await refresh(); setNotice('Saved report deleted.');
    } catch (e) { setNotice(e.message); }
    setBusy('');
  };
  const newReport = () => {
    if (sheets.length && !window.confirm('Start a new report and clear the current working copy?')) return;
    setId(''); setTitle('Weight MIS report'); setSheets([]); setNotice('');
  };

  return <MainLayout>
    <Head><title>Weight MIS — easyOp</title></Head>
    <div className={s.page}>
      <header><h1>Weight MIS</h1><p>Turn shipment weight sheets into client Excel reports.</p></header>
      <section className={s.card}>
        <h2>Generate from saved weight sheets</h2>
        <div className={s.fields}>
          <label className={s.field}>Client
            <select value={clientId} disabled={Boolean(busy)} onChange={(e) => {
              const id = e.target.value;
              setClientId(id);
              setCycleDay(String(clients.find((c) => String(c.id) === id)?.weightBillingCycleDay || ''));
            }}>
              <option value="">Select a client</option>
              {clients.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
          </label>
          <label className={s.field}>Billing cycle day
            <input type="number" min="1" max="31" value={cycleDay} disabled={!selectedClient || Boolean(busy)}
              onChange={(e) => setCycleDay(e.target.value)} />
          </label>
          <label className={s.field}>Period start month
            <input type="month" value={month} disabled={Boolean(busy)} onChange={(e) => setMonth(e.target.value)} />
          </label>
        </div>
        {clientError && <p role="alert" className={s.warning}>{clientError}</p>}
        {period && <p>Period starts {period.start} and ends before {period.end}. The next cycle includes the end date.</p>}
        <div className={s.actions}>
          <button disabled={!selectedClient || !period || Boolean(busy)} onClick={saveCycle}>Save billing day</button>
          <button className={s.primary} disabled={!selectedClient || !period || Boolean(busy) ||
            String(selectedClient?.weightBillingCycleDay || '') !== cycleDay} onClick={generate}>Generate report</button>
        </div>
        <p>Save the client billing day before generating. Only sheets linked to this client are included.</p>
      </section>
      <section className={s.card}>
        <div className={s.heading}>
          <h2>Saved reports</h2>
          <button disabled={listLoading || Boolean(busy)} onClick={refresh}>{listLoading ? 'Refreshing…' : 'Refresh list'}</button>
        </div>
        {listError && <p role="alert" className={s.warning}>{listError}</p>}
        {!listLoading && !listError && !saved.length && <p>No saved reports yet.</p>}
        {saved.map((r) => <div className={s.saved} key={r.id}><span>{r.title}{r.updated_at ? ' · ' + new Date(r.updated_at).toLocaleDateString() : ''}</span>
          <button disabled={Boolean(busy)} onClick={() => load(r.id)}>Open</button>
          <button disabled={Boolean(busy)} onClick={() => removeSaved(r.id)}>Delete</button>
        </div>)}
      </section>
      <section className={s.card}>
        <div className={s.actions}>
          <label className={s.field}>Report name<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} /></label>
          <label className={s.field}>Upload PDFs<input type="file" accept="application/pdf,.pdf" multiple disabled={Boolean(busy)} onChange={upload} /></label>
          <button disabled={Boolean(busy)} onClick={() => setSheets((v) => [...v, emptySheet()])}>Add sheet manually</button>
          <button disabled={Boolean(busy)} onClick={newReport}>New report</button>
        </div>
        <p>Default divisor 4750, minimum 10 kg and rate ₹40/kg are editable for each sheet. Tracking numbers absent from the PDF can be entered manually.</p>
        <p role="status">{busy || notice}</p>
      </section>
      {sheets.map((sheet, si) => {
        const totals = weightMisTotals(sheet);
        const incomplete = sheet.rows.some((r) => !r.l || !r.w || !r.h);
        return <section className={s.card} key={si}>
          <div className={s.heading}><h2>Shipment sheet {si + 1}</h2>
            <button disabled={Boolean(busy)} onClick={() => setSheets((v) => v.filter((_, i) => i !== si))}>Remove sheet</button>
          </div>
          {sheet.source && <p>{sheet.source}{!sheet.roundChargeable && ` · page ${sheet.page}`}</p>}
          <div className={s.fields}>
            {[['location', 'Location', 'text'], ['client', 'Client', 'text'], ['date', 'Date', 'date'], ['tracking', 'Tracking number', 'text'],
              ['divisor', 'Volumetric divisor', 'number'], ['minimum', 'Minimum chargeable (kg)', 'number'], ['rate', 'Rate (₹/kg)', 'number']].map(([key, label, type]) =>
              <label className={s.field} key={key}>{label}<input type={type} min={type === 'number' ? (key === 'divisor' ? '0.000001' : '0') : undefined}
                step={type === 'number' ? 'any' : undefined} value={sheet[key] ?? ''} onChange={(e) => updateSheet(si, { [key]: e.target.value })} /></label>)}
          </div>
          {sheet.expectedBoxes != null && Number(sheet.expectedBoxes) !== sheet.rows.length &&
            <p className={s.warning}>PDF lists {sheet.expectedBoxes} boxes. The table currently has {sheet.rows.length} rows.</p>}
          {incomplete && <p className={s.warning}>Some dimensions are missing. Those boxes use actual weight and the minimum for chargeable weight until dimensions are supplied.</p>}
          <div className={s.scroll}><table>
            <thead><tr>{['Box', 'Actual kg', 'L cm', 'W cm', 'H cm', 'Vol. kg', 'Chargeable kg override', 'Chargeable kg', 'Cost ₹', 'Notes', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>{sheet.rows.map((row, ri) => {
              const calc = calculateWeightMis(row, sheet);
              return <tr key={ri}>
                <td>{ri + 1}</td>
                {['actual', 'l', 'w', 'h'].map((key) => <td key={key}><input aria-label={'Box ' + (ri + 1) + ' ' + key} type="number" min="0.000001" step="any" value={row[key] ?? ''} onChange={(e) => updateRow(si, ri, key, e.target.value)} /></td>)}
                <td>{format(calc.volume)}</td>
                <td><input aria-label={'Box ' + (ri + 1) + ' chargeable override'} type="number" min="0.000001" step="any" placeholder="Auto" value={row.chargeable ?? ''} onChange={(e) => updateRow(si, ri, 'chargeable', e.target.value)} /></td>
                <td>{format(calc.chargeable)}</td><td>{format(calc.cost)}</td>
                <td><input aria-label={'Box ' + (ri + 1) + ' notes'} value={row.notes || ''} onChange={(e) => updateRow(si, ri, 'notes', e.target.value)} /></td>
                <td><button onClick={() => updateSheet(si, { rows: sheet.rows.filter((_, i) => i !== ri) })}>Remove</button></td>
              </tr>;
            })}</tbody>
          </table></div>
          <div className={s.actions}>
            <button onClick={() => updateSheet(si, { rows: [...sheet.rows, emptyBox()] })}>Add box</button>
            <strong>Totals · Actual {format(totals.actual)} kg · Vol. {format(totals.volume)} kg · Chargeable {format(totals.chargeable)} kg · ₹{format(totals.cost)}</strong>
          </div>
        </section>;
      })}
      {sheets.length > 0 && <div className={s.card}><div className={s.actions}>
        <button className={s.primary} disabled={Boolean(busy)} onClick={exportExcel}>Download Excel</button>
        <button disabled={Boolean(busy)} onClick={save}>{id ? 'Update saved report' : 'Save report'}</button>
      </div><p role="status">{busy || notice}</p>
      <p>Save an incomplete draft at any time. Excel requires an actual weight for every box.</p></div>}
    </div>
  </MainLayout>;
}
