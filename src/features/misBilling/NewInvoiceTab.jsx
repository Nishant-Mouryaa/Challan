import React, { useMemo, useState } from 'react';
import { classifyZone, computeTotals, toPaise } from "../../lib/misBilling";
import { PRODUCTS, priceFreight } from "../../lib/misRatePlans";
import s from "../../styles/misBilling.module.css";
import { requestJson, sendJson, inr, shortDate, todayIso, previousMonthRange } from "./shared";
import { isRated } from "./RateCardsTab";

export function NewInvoiceTab({ clients, ratedCount, onCreated, onError, onGoRates }) {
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
