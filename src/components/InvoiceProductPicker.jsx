import React, { useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../lib/supabaseClient';
import { displayBarcode as readable, normalizeBarcode } from '../utils/retailBarcode.mjs';
import RetailBarcodeCamera from './RetailBarcodeCamera';
import HsnCodeLookup from './HsnCodeLookup';
<<<<<<< Updated upstream
import { suggestProductClassification } from '../utils/productClassification.mjs';
import ProductTariffSuggestions from './ProductTariffSuggestions';
import ProductLabelReader from './ProductLabelReader';
=======
import { useHsnSuggestion } from '../hooks/useHsnSuggestion';
>>>>>>> Stashed changes
import s from '../styles/productScanner.module.css';

const emptyProduct = () => ({ barcode: '', description: '', hsnCode: '', category: '' });
export default function InvoiceProductPicker({ onAdd, onClose }) {
  const dialogRef = useRef(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState('scan');
  const [camera, setCamera] = useState(true);
  const [barcode, setBarcode] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);
  const [manage, setManage] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sourceCategory, setSourceCategory] = useState('');
<<<<<<< Updated upstream
  const [lookupMatches, setLookupMatches] = useState([]);
  const [lookupPartial, setLookupPartial] = useState(false);
  const [hsnSearch, setHsnSearch] = useState({ query: '', revision: 0 });
=======
  // The HSN we filled in ourselves. A code the user typed is never overwritten.
  const autoHsn = useRef('');
  const manualHsn = useRef(false);
  const suggestion = useHsnSuggestion(form.description, sourceCategory);

  useEffect(() => {
    if (stage !== 'form' || !suggestion) return;
    const canFill = !manualHsn.current && (
      !form.hsnCode || form.hsnCode === autoHsn.current
    );
    const hsnCode = canFill ? suggestion.hsnCode : form.hsnCode;
    const category = form.category || suggestion.category;
    if (hsnCode === form.hsnCode && category === form.category) return;
    if (canFill) autoHsn.current = hsnCode;
    setForm((current) => ({ ...current, hsnCode, category }));
    if (hsnCode !== form.hsnCode) setConfirmed(false);
  }, [stage, suggestion, form.hsnCode, form.category]);
>>>>>>> Stashed changes

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  useEffect(() => {
    let active = true;
    authenticatedFetch('/api/invoice-products')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load catalogue.');
        if (active) setProducts(data);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const openForm = (product, isManage = false) => {
    setCamera(false);
    setForm({ barcode: readable(product.barcode), description: product.description || '', hsnCode: product.hsnCode || '', category: product.category || '' });
    setSourceCategory('');
<<<<<<< Updated upstream
    setLookupMatches([]);
    setLookupPartial(false);
    setHsnSearch({ query: '', revision: 0 });
=======
    autoHsn.current = '';
    manualHsn.current = false;
>>>>>>> Stashed changes
    setEditingId(product.id ?? null);
    setConfirmed(Boolean(product.id));
    setRemember(true);
    setManage(isManage);
    setError('');
    setStage('form');
  };

  const acceptBarcode = (value) => {
    const normalized = normalizeBarcode(value);
    if (!normalized) {
      setError('Enter a valid 8, 12, 13 or 14 digit GTIN barcode.');
      return;
    }
    const existing = products.find((p) => p.barcode === normalized);
    openForm(existing || { ...emptyProduct(), barcode: value });
  };

  const lookupProduct = async () => {
    const normalized = normalizeBarcode(form.barcode);
    if (!normalized) return;
    setBusy(true);
    setError('');
    setLookupMatches([]);
    setLookupPartial(false);
    try {
      const response = await authenticatedFetch(`/api/invoice-products?lookup=${normalized}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!data.found) throw new Error('Product not found. Type its name and a category and HSN will be suggested.');
<<<<<<< Updated upstream
      setLookupMatches(data.matches || []);
      setLookupPartial(Boolean(data.partial));
=======
      setSourceCategory(data.sourceCategory);
      applyDescription(data.description);
      setConfirmed(false);
>>>>>>> Stashed changes
    } catch (err) { setError(err.message || 'Product lookup unavailable.'); }
    finally { setBusy(false); }
  };

<<<<<<< Updated upstream
  // Changing the description invalidates the previous classification confirmation.
  const applyDescription = (description, source) => {
    const suggestion = suggestProductClassification(description, source);
    setForm((current) => ({ ...current, description, category: suggestion?.category || '' }));
=======
  // Clear only our own previous suggestion when the description changes.
  const applyDescription = (description) => {
    const previousAutoHsn = autoHsn.current;
    autoHsn.current = '';
    setForm((current) => ({
      ...current,
      description,
      category: '',
      hsnCode: previousAutoHsn && current.hsnCode === previousAutoHsn ? '' : current.hsnCode,
    }));
>>>>>>> Stashed changes
    setConfirmed(false);
  };

  const save = async () => {
    if ((form.barcode && !normalizeBarcode(form.barcode)) || !form.description.trim() ||
        !/^(\d{4}|\d{6}|\d{8})$/.test(form.hsnCode.trim()) || !confirmed) {
      setError('Enter a description and HSN, check any barcode, then confirm the classification.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (remember || manage) {
        const response = await authenticatedFetch(
          `/api/invoice-products${editingId ? `?id=${editingId}` : ''}`,
          { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to save product.');
        setProducts((previous) => [...previous.filter((p) => p.id !== data.id), data]);
      }
      if (manage) setStage('library');
      else { onAdd({ description: form.description.trim(), hsnCode: form.hsnCode.trim() }); onClose(); }
    } catch (err) { setError(err.message || 'Unable to save product.'); }
    finally { setBusy(false); }
  };

  const remove = async (product) => {
    if (!window.confirm(`Remove ${product.description} from the catalogue?`)) return;
    setBusy(true);
    try {
      const response = await authenticatedFetch(`/api/invoice-products?id=${product.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Unable to remove product.');
      setProducts((previous) => previous.filter((p) => p.id !== product.id));
      setError('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const changeStage = (next) => {
    setCamera(false);
    setError('');
    setStage(next);
  };
  const update = (key, value) => {
    if (key === 'hsnCode') manualHsn.current = true;
    setForm((current) => ({ ...current, [key]: value }));
    if (key === 'barcode') {
      setLookupMatches([]);
      setLookupPartial(false);
      setSourceCategory('');
    }
    setConfirmed(false);
  };
  const matches = products.filter((p) =>
    `${p.description} ${p.category || ''} ${p.hsnCode} ${readable(p.barcode)}`.toLowerCase().includes(query.toLowerCase().trim())
  );

  return (
    <dialog ref={dialogRef} className={s.dialog} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className={s.header}>
        <h2>{stage === 'scan' ? 'Scan product' : stage === 'library' ? 'Product catalogue' : 'Confirm product'}</h2>
        <button type="button" className={s.secondary} onClick={onClose} aria-label="Close product picker">Close</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      {loading && <p role="status">Loading catalogue…</p>}
      {stage === 'scan' && <>
        {!loading && camera && <RetailBarcodeCamera onScan={acceptBarcode} />}
        {!camera && <button type="button" className={s.secondary} onClick={() => setCamera(true)}>Start camera</button>}
        <label className={s.field}>Barcode number
          <input value={barcode} inputMode="numeric" placeholder="Enter barcode" onChange={(e) => setBarcode(e.target.value.replace(/\D/g, '').slice(0, 14))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); acceptBarcode(barcode); } }} />
        </label>
        <div className={s.actions}>
          <button type="button" className={s.primary} disabled={loading} onClick={() => acceptBarcode(barcode)}>Find product</button>
          <button type="button" className={s.secondary} onClick={() => changeStage('library')}>Browse catalogue</button>
          <button type="button" className={s.secondary} disabled={loading} onClick={() => openForm(emptyProduct())}>Enter without barcode</button>
        </div>
      </>}
      {stage === 'library' && <>
        <label className={s.field}>Search products
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, HSN or barcode" />
        </label>
        <div className={s.results}>
          {!loading && !matches.length && <p>No matching saved products.</p>}
          {matches.map((product) => <div className={s.result} key={product.id}>
            <div><strong>{product.description}</strong><small>{readable(product.barcode)} · HSN {product.hsnCode}</small></div>
            <div className={s.actions}>
              <button type="button" className={s.primary} onClick={() => openForm(product)}>Use</button>
              <button type="button" className={s.secondary} onClick={() => openForm(product, true)}>Edit</button>
              <button type="button" className={s.secondary} disabled={busy} onClick={() => remove(product)}>Remove</button>
            </div>
          </div>)}
        </div>
        <button type="button" className={s.secondary} onClick={() => changeStage('scan')}>Scan a barcode</button>
      </>}
      {stage === 'form' && <>
        <label className={s.field}>Barcode
          <input value={form.barcode} disabled={Boolean(editingId)} inputMode="numeric"
            onChange={(e) => update('barcode', e.target.value.replace(/\D/g, '').slice(0, 14))} />
        </label>
        {!editingId && <div className={s.lookup}>
          <button type="button" className={s.secondary} disabled={busy || !normalizeBarcode(form.barcode)} onClick={lookupProduct}>{busy ? 'Please wait…' : 'Look up product'}</button>
          <small>Shares this barcode with Open Food, Beauty and Products Facts and UPCitemdb. Coverage varies.</small>
        </div>}
        {lookupMatches.length > 0 && <section className={s.suggestions} aria-label="Product lookup matches">
          <strong>Choose the matching product</strong>
          {lookupPartial && <small>Some sources were unavailable.</small>}
          {lookupMatches.map((match) => (
            <button type="button" key={match.source + match.description} className={s.tariffOption}
              onClick={() => {
                setSourceCategory(match.sourceCategory || '');
                applyDescription(match.description, match.sourceCategory || '');
                setLookupMatches([]);
              }}>
              <strong>{match.source}</strong><span>{match.description}</span>
            </button>
          ))}
        </section>}
        {!editingId && <ProductLabelReader onText={(text) => {
          setSourceCategory('');
          applyDescription(text, '');
        }} />}
        <label className={s.field}>Description of goods
<<<<<<< Updated upstream
          <textarea value={form.description} maxLength={500} onChange={(e) => {
            setSourceCategory('');
            applyDescription(e.target.value, '');
          }} />
        </label>
        <ProductTariffSuggestions description={form.description} sourceCategory={sourceCategory}
          onSelect={(code) => update('hsnCode', code)}
          onSearchHeading={(query) => setHsnSearch((previous) => ({ query, revision: previous.revision + 1 }))} />
        <HsnCodeLookup key={hsnSearch.revision} itemIndex="catalogue" initialQuery={hsnSearch.query}
          onSelect={(match) => update('hsnCode', match.code)} />
=======
          <textarea value={form.description} maxLength={500} onChange={(e) => applyDescription(e.target.value)} />
        </label>
        {suggestion && <div className={s.lookup}>
          <small>{suggestion.category && <>Category: <strong>{suggestion.category}</strong> ? </>}Suggested HSN {suggestion.hsnCode} ({suggestion.label})</small>
          {form.hsnCode !== suggestion.hsnCode && <button type="button" className={s.secondary} onClick={() => update('hsnCode', suggestion.hsnCode)}>Use {suggestion.hsnCode}</button>}
        </div>}
        <HsnCodeLookup itemIndex="catalogue" onSelect={(match) => update('hsnCode', match.code)} />
>>>>>>> Stashed changes
        <label className={s.field}>HSN code
          <input value={form.hsnCode} inputMode="numeric" maxLength={8} onChange={(e) => update('hsnCode', e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className={s.check}><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I have checked the HSN classification for these goods.
        </label>
        {!manage && <label className={s.check}><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Save to this workspace’s catalogue
        </label>}
        <p className={s.hint}>Quantity, rate and box number can be edited on the invoice.</p>
        <div className={s.actions}>
          <button type="button" className={s.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : manage ? 'Save changes' : 'Add to invoice'}</button>
          <button type="button" className={s.secondary} onClick={() => changeStage('library')}>Catalogue</button>
        </div>
      </>}
    </dialog>
  );
}
