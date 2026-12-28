import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import workspace from '../styles/challanWorkspace.module.css';
import styles from '../styles/quotation.module.css';
import QuotationDocument from './QuotationDocument';
import MobilePreview from './Layout/MobilePreview';
import ClientSelector from './ClientSelector';
import { authenticatedFetch } from '../lib/supabaseClient';
import { downloadQuotationPdf, quotationFileName } from '../utils/quotationPdf';
import {
  PARAM_FIELDS,
  buildNewQuotation,
  generateQuotationNo,
  newBanner,
  newRateList,
  newRateTable,
  normalizeQuotation,
} from '../data/quotationDefaults';

const PRINT_CLASS = 'printing-quotation';
const PAGE_WIDTH_PX = (210 * 96) / 25.4;

/** Shrinks the A4 pages to fit the preview column. */
const ScaledPreview = ({ children }) => {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => {
      setScale(Math.min(1, outer.clientWidth / PAGE_WIDTH_PX) || 0.6);
      setHeight(inner.offsetHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.previewOuter} ref={outerRef} style={{ height: height * scale }}>
      <div
        ref={innerRef}
        style={{ width: '210mm', transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        {children}
      </div>
    </div>
  );
};

const Field = ({ label, children, wide = false }) => (
  <label className={`${styles.field} ${wide ? styles.wide : ''}`}>
    <span>{label}</span>
    {children}
  </label>
);

const move = (list, from, to) => {
  if (to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const QuotationForm = ({ initialData = null }) => {
  const [data, setData] = useState(() =>
    initialData ? normalizeQuotation(initialData) : buildNewQuotation()
  );
  const [savedId, setSavedId] = useState(initialData?.id || null);
  const [clientId, setClientId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [portalReady, setPortalReady] = useState(false);
  const [savedQuotations, setSavedQuotations] = useState([]);
  const [pricingSourceId, setPricingSourceId] = useState('');
  const [loadingPricingSources, setLoadingPricingSources] = useState(true);
  const exportRef = useRef(null);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadPricingSources = async () => {
      try {
        const response = await authenticatedFetch('/api/quotations');
        if (!response.ok) throw new Error('Unable to load saved quotations.');
        const quotations = await response.json();
        if (!cancelled) setSavedQuotations(Array.isArray(quotations) ? quotations : []);
      } catch (error) {
        if (!cancelled) setNotice({ type: 'error', text: error.message || 'Unable to load saved quotations.' });
      } finally {
        if (!cancelled) setLoadingPricingSources(false);
      }
    };
    loadPricingSources();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const before = () => document.body.classList.add(PRINT_CLASS);
    const after = () => document.body.classList.remove(PRINT_CLASS);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, []);

  /* ---------- state helpers ---------- */

  const setField = (field, value) => setData((previous) => ({ ...previous, [field]: value }));

  const setParam = (key, value) =>
    setData((previous) => ({ ...previous, params: { ...previous.params, [key]: value } }));

  const setListItem = (field, index, value) =>
    setData((previous) => {
      const list = previous[field].slice();
      list[index] = value;
      return { ...previous, [field]: list };
    });

  const addListItem = (field, value) =>
    setData((previous) => ({ ...previous, [field]: [...previous[field], value] }));

  const removeListItem = (field, index) =>
    setData((previous) => ({
      ...previous,
      [field]: previous[field].filter((_, itemIndex) => itemIndex !== index),
    }));

  const moveListItem = (field, index, direction) =>
    setData((previous) => ({ ...previous, [field]: move(previous[field], index, index + direction) }));

  const patchSection = (id, patch) =>
    setData((previous) => ({
      ...previous,
      rateSections: previous.rateSections.map((section) =>
        section.id === id
          ? { ...section, ...(typeof patch === 'function' ? patch(section) : patch) }
          : section
      ),
    }));

  const addSection = (section) =>
    setData((previous) => ({ ...previous, rateSections: [...previous.rateSections, section] }));

  /* ---------- client ---------- */

  const handleClientSelect = (client) => {
    setClientId(client ? client.id : null);
    if (!client) return;
    const cityLine = [client.city, client.state].filter(Boolean).join(', ');
    const lastLine = [cityLine, client.pin].filter(Boolean).join(' - ');
    setData((previous) => ({
      ...previous,
      toCompany: client.name || '',
      toName: client.contactPerson || previous.toName,
      toAddress: [client.address, lastLine].filter(Boolean).join('\n'),
    }));
  };

  const applyPricingFromQuotation = () => {
    const source = savedQuotations.find((quotation) => String(quotation.id) === pricingSourceId);
    if (!source) return;

    const normalized = normalizeQuotation(source);
    setData((previous) => ({
      ...previous,
      rateSections: JSON.parse(JSON.stringify(normalized.rateSections || [])),
      params: { ...(normalized.params || {}) },
      notes: JSON.parse(JSON.stringify(normalized.notes || [])),
      includeNotes: normalized.includeNotes,
      terms: JSON.parse(JSON.stringify(normalized.terms || [])),
      includeTerms: normalized.includeTerms,
      footerText: normalized.footerText,
    }));
    setNotice({
      type: 'success',
      text: `Copied rates and commercial details from ${source.quotationNo || source.toCompany || 'the saved quotation'}.`,
    });
  };

  /* ---------- actions ---------- */

  const validate = () => {
    if (!String(data.toCompany || '').trim()) return 'Enter the company name the quotation is for.';
    if (!data.rateSections?.length) return 'Add at least one rate table or rate list.';
    return '';
  };

  const save = async ({ asNew = false } = {}) => {
    const problem = validate();
    if (problem) {
      setNotice({ type: 'error', text: problem });
      return;
    }

    const payload = asNew ? { ...data, quotationNo: generateQuotationNo() } : data;
    const update = savedId && !asNew;

    setSaving(true);
    setNotice({ type: '', text: '' });
    try {
      const response = await authenticatedFetch(
        update ? `/api/quotations/${savedId}` : '/api/quotations',
        {
          method: update ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to save this quotation.');
      setSavedId(result.id);
      setData((previous) => ({ ...previous, quotationNo: result.quotationNo || payload.quotationNo }));
      setNotice({
        type: 'success',
        text: update
          ? 'Changes saved.'
          : `Saved quotation ${result.quotationNo || payload.quotationNo}.`,
      });
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Unable to save this quotation.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setNotice({ type: '', text: '' });
    try {
      await downloadQuotationPdf(exportRef.current, quotationFileName(data));
    } catch (error) {
      console.error('Quotation PDF failed:', error);
      setNotice({ type: 'error', text: error.message || 'Could not create the PDF.' });
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    document.body.classList.add(PRINT_CLASS);
    window.print();
  };

  const startNew = () => {
    setSavedId(null);
    setClientId(null);
    setData(buildNewQuotation());
    setNotice({ type: '', text: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- rate section editors ---------- */

  const renderTable = (section) => {
    const columnCount = section.columns.length;
    const gridTemplate = `repeat(${columnCount}, minmax(86px, 1fr)) 34px`;

    const setCell = (row, column, value) =>
      patchSection(section.id, (current) => ({
        rows: current.rows.map((cells, rowIndex) =>
          rowIndex === row ? cells.map((cell, cellIndex) => (cellIndex === column ? value : cell)) : cells
        ),
      }));

    const setColumn = (column, value) =>
      patchSection(section.id, (current) => ({
        columns: current.columns.map((name, index) => (index === column ? value : name)),
      }));

    return (
      <>
        <div className={styles.tableScroller}>
          <div className={styles.tableEditor} style={{ gridTemplateColumns: gridTemplate }}>
            {section.columns.map((name, column) => (
              <input
                key={`h${column}`}
                className={`${styles.cellInput} ${styles.headCell}`}
                value={name}
                onChange={(event) => setColumn(column, event.target.value)}
                aria-label={`Column ${column + 1} heading`}
              />
            ))}
            <span />
            {section.rows.map((cells, row) => (
              <React.Fragment key={`r${row}`}>
                {section.columns.map((_, column) => (
                  <input
                    key={`c${row}-${column}`}
                    className={styles.cellInput}
                    value={cells[column] ?? ''}
                    inputMode={column === 0 ? 'text' : 'decimal'}
                    onChange={(event) => setCell(row, column, event.target.value)}
                    aria-label={`Row ${row + 1}, ${section.columns[column] || `column ${column + 1}`}`}
                  />
                ))}
                <button
                  type="button"
                  className={styles.removeRow}
                  disabled={section.rows.length === 1}
                  onClick={() =>
                    patchSection(section.id, (current) => ({
                      rows: current.rows.filter((_, rowIndex) => rowIndex !== row),
                    }))
                  }
                  aria-label={`Remove row ${row + 1}`}
                >
                  ×
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
        <div className={styles.addRow}>
          <button
            type="button"
            className={styles.smallButton}
            onClick={() =>
              patchSection(section.id, (current) => ({
                rows: [...current.rows, current.columns.map(() => '')],
              }))
            }
          >
            + Row
          </button>
          <button
            type="button"
            className={styles.smallButton}
            onClick={() =>
              patchSection(section.id, (current) => ({
                columns: [...current.columns, 'New column'],
                rows: current.rows.map((cells) => [...cells, '']),
              }))
            }
          >
            + Column
          </button>
          <button
            type="button"
            className={`${styles.smallButton} ${styles.dangerButton}`}
            disabled={columnCount <= 2}
            onClick={() =>
              patchSection(section.id, (current) => ({
                columns: current.columns.slice(0, -1),
                rows: current.rows.map((cells) => cells.slice(0, -1)),
              }))
            }
          >
            − Last column
          </button>
        </div>
      </>
    );
  };

  const renderRates = (section) => (
    <>
      <div className={styles.grid}>
        <Field label="Heading (e.g. AIR CARGO, SURFACE)">
          <input
            value={section.heading}
            onChange={(event) => patchSection(section.id, { heading: event.target.value })}
          />
        </Field>
        <Field label="Note (e.g. Minimum chargeable wt 5 Kg)">
          <input
            value={section.note}
            onChange={(event) => patchSection(section.id, { note: event.target.value })}
          />
        </Field>
      </div>
      <div>
        <p className={styles.subLabel}>Destination and rate</p>
        <div className={styles.detailsBody} style={{ padding: 0 }}>
          {section.rows.map((row, index) => (
            <div className={styles.rateRow} key={index}>
              <input
                className={styles.cellInput}
                value={row.label}
                placeholder="Within Zone"
                onChange={(event) =>
                  patchSection(section.id, (current) => ({
                    rows: current.rows.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, label: event.target.value } : item
                    ),
                  }))
                }
                aria-label={`Destination ${index + 1}`}
              />
              <input
                className={styles.cellInput}
                value={row.value}
                inputMode="decimal"
                placeholder="220"
                onChange={(event) =>
                  patchSection(section.id, (current) => ({
                    rows: current.rows.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, value: event.target.value } : item
                    ),
                  }))
                }
                aria-label={`Rate ${index + 1}`}
              />
              <button
                type="button"
                className={styles.removeRow}
                disabled={section.rows.length === 1}
                onClick={() =>
                  patchSection(section.id, (current) => ({
                    rows: current.rows.filter((_, itemIndex) => itemIndex !== index),
                  }))
                }
                aria-label={`Remove destination ${index + 1}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.addRow} style={{ marginTop: 0 }}>
        <button
          type="button"
          className={styles.smallButton}
          onClick={() =>
            patchSection(section.id, (current) => ({
              rows: [...current.rows, { label: '', value: '' }],
            }))
          }
        >
          + Destination
        </button>
      </div>
    </>
  );

  const sectionTitle = (section) =>
    section.type === 'table'
      ? 'Weight slab table'
      : section.type === 'banner'
        ? 'Highlighted heading'
        : 'Rate list';

  /* ---------- render ---------- */

  const sections = data.rateSections || [];

  return (
    <div className={workspace.page}>
      <header className={workspace.pageHeader}>
        <div>
          <div className={workspace.eyebrow}>CLIENT OFFERS</div>
          <h1>{savedId ? 'Edit quotation' : 'New quotation'}</h1>
          <p>
            Set the client, rates and conditions. The preview is the exact document that gets saved,
            printed or downloaded as PDF.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link
            href="/view-quotations"
            className={`${workspace.button} ${workspace.secondaryButton}`}
          >
            Saved quotations
          </Link>
          {savedId && (
            <button
              type="button"
              className={`${workspace.button} ${workspace.secondaryButton}`}
              onClick={() => save({ asNew: true })}
              disabled={saving}
              title="Keep this one and save a copy under a new number, e.g. for another client"
            >
              Save as new
            </button>
          )}
          <button
            type="button"
            className={`${workspace.button} ${workspace.secondaryButton}`}
            onClick={() => save()}
            disabled={saving}
          >
            {saving ? 'Saving…' : savedId ? 'Save changes' : 'Save'}
          </button>
          <button
            type="button"
            className={`${workspace.button} ${workspace.secondaryButton}`}
            onClick={handlePrint}
          >
            Print
          </button>
          <button
            type="button"
            className={`${workspace.button} ${workspace.primaryButton}`}
            onClick={handleDownload}
            disabled={downloading}
          >
            {downloading ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </div>
      </header>

      {notice.text && (
        <div
          className={notice.type === 'error' ? workspace.errorAlert : workspace.successAlert}
          role={notice.type === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
          {notice.type === 'success' && (
            <button type="button" className={styles.linkButton} onClick={startNew}>
              Start new quotation
            </button>
          )}
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.formColumn}>
          {/* ---- client ---- */}
          <section className={styles.card}>
            <h2>Quotation &amp; client</h2>
            <div className={styles.grid}>
              <div className={styles.wide}>
                <div className={styles.pricingSource}>
                  <Field label="Use pricing from a saved quotation (for a new client)">
                    <select
                      value={pricingSourceId}
                      onChange={(event) => setPricingSourceId(event.target.value)}
                      disabled={loadingPricingSources}
                    >
                      <option value="">
                        {loadingPricingSources ? 'Loading saved quotations…' : '-- Select a saved quotation --'}
                      </option>
                      {savedQuotations.map((quotation) => (
                        <option key={quotation.id} value={String(quotation.id)}>
                          {quotation.quotationNo || 'Quotation'} — {quotation.toCompany || 'Unknown client'}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    type="button"
                    className={`${workspace.button} ${workspace.secondaryButton}`}
                    onClick={applyPricingFromQuotation}
                    disabled={!pricingSourceId}
                  >
                    Apply pricing
                  </button>
                </div>
                <p className={styles.hint}>
                  Copies rates, parameters, notes, terms and footer while keeping the new client's
                  details unchanged.
                </p>
              </div>
              <Field label="Quotation no.">
                <input
                  value={data.quotationNo}
                  onChange={(event) => setField('quotationNo', event.target.value)}
                />
              </Field>
              <Field label="Date">
                <input
                  type="date"
                  value={data.date}
                  onChange={(event) => setField('date', event.target.value)}
                />
              </Field>
              <div className={styles.wide}>
                <ClientSelector
                  label="Fill from a saved client (optional)"
                  onSelect={handleClientSelect}
                  selectedClientId={clientId}
                />
              </div>
              <Field label="Company name *">
                <input
                  value={data.toCompany}
                  onChange={(event) => setField('toCompany', event.target.value)}
                  placeholder="Bruker Scientific India Ltd – B Bio"
                />
              </Field>
              <Field label="Attention (contact person)">
                <input
                  value={data.toName}
                  onChange={(event) => setField('toName', event.target.value)}
                  placeholder="Mr Vijay Mudliar"
                />
              </Field>
              <Field label="Address" wide>
                <textarea
                  value={data.toAddress}
                  onChange={(event) => setField('toAddress', event.target.value)}
                  placeholder={'6th Floor, Andheri East\nMumbai - 400093'}
                />
              </Field>
            </div>
          </section>

          {/* ---- letter ---- */}
          <section className={styles.card}>
            <h2>Cover letter</h2>
            <div className={styles.grid}>
              <Field label="Opening paragraph" wide>
                <textarea
                  value={data.introText}
                  onChange={(event) => setField('introText', event.target.value)}
                />
              </Field>
              <label className={`${styles.toggle} ${styles.wide}`}>
                <input
                  type="checkbox"
                  checked={data.includeProfile}
                  onChange={(event) => setField('includeProfile', event.target.checked)}
                />
                <span>
                  Include the company profile paragraphs
                  <small>Turn off for repeat clients who only need the rates.</small>
                </span>
              </label>
              <Field label="Closing paragraph" wide>
                <textarea
                  value={data.closingText}
                  onChange={(event) => setField('closingText', event.target.value)}
                />
              </Field>
            </div>

            {data.includeProfile && (
              <details className={styles.details}>
                <summary>Edit company profile paragraphs ({data.profileBlocks.length})</summary>
                <div className={styles.detailsBody}>
                  {data.profileBlocks.map((block, index) => (
                    <div className={styles.itemBox} key={index}>
                      <div className={styles.itemHead}>
                        <span>Paragraph {index + 1}</span>
                        <span className={styles.sectionActions}>
                          <button
                            type="button"
                            className={styles.smallButton}
                            disabled={index === 0}
                            onClick={() => moveListItem('profileBlocks', index, -1)}
                            aria-label="Move paragraph up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className={styles.smallButton}
                            disabled={index === data.profileBlocks.length - 1}
                            onClick={() => moveListItem('profileBlocks', index, 1)}
                            aria-label="Move paragraph down"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className={`${styles.smallButton} ${styles.dangerButton}`}
                            onClick={() => removeListItem('profileBlocks', index)}
                          >
                            Remove
                          </button>
                        </span>
                      </div>
                      <input
                        value={block.title}
                        placeholder="Heading"
                        onChange={(event) =>
                          setListItem('profileBlocks', index, { ...block, title: event.target.value })
                        }
                        aria-label={`Paragraph ${index + 1} heading`}
                      />
                      <textarea
                        value={block.text}
                        onChange={(event) =>
                          setListItem('profileBlocks', index, { ...block, text: event.target.value })
                        }
                        aria-label={`Paragraph ${index + 1} text`}
                      />
                    </div>
                  ))}
                  <div className={styles.addRow} style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className={styles.addButton}
                      onClick={() => addListItem('profileBlocks', { title: '', text: '' })}
                    >
                      + Add paragraph
                    </button>
                  </div>
                </div>
              </details>
            )}
          </section>

          {/* ---- rates ---- */}
          <section className={styles.card}>
            <h2>Rates</h2>
            <p className={styles.hint}>
              Type plain numbers and they print as 110/-. Anything else (N/A, a note) prints as you
              type it.
            </p>
            <div className={styles.detailsBody} style={{ padding: 0 }}>
              {sections.map((section, index) => (
                <div className={styles.sectionBox} key={section.id}>
                  <div className={styles.itemHead}>
                    <span>{sectionTitle(section)}</span>
                    <span className={styles.sectionActions}>
                      <button
                        type="button"
                        className={styles.smallButton}
                        disabled={index === 0}
                        onClick={() => moveListItem('rateSections', index, -1)}
                        aria-label="Move section up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={styles.smallButton}
                        disabled={index === sections.length - 1}
                        onClick={() => moveListItem('rateSections', index, 1)}
                        aria-label="Move section down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={`${styles.smallButton} ${styles.dangerButton}`}
                        onClick={() => removeListItem('rateSections', index)}
                      >
                        Remove
                      </button>
                    </span>
                  </div>
                  {section.type === 'table' && renderTable(section)}
                  {section.type === 'rates' && renderRates(section)}
                  {section.type === 'banner' && (
                    <Field label="Heading text">
                      <input
                        value={section.text}
                        onChange={(event) => patchSection(section.id, { text: event.target.value })}
                      />
                    </Field>
                  )}
                </div>
              ))}
            </div>
            <div className={styles.addRow}>
              <button type="button" className={styles.addButton} onClick={() => addSection(newRateList())}>
                + Rate list
              </button>
              <button type="button" className={styles.addButton} onClick={() => addSection(newRateTable())}>
                + Weight slab table
              </button>
              <button type="button" className={styles.addButton} onClick={() => addSection(newBanner())}>
                + Highlighted heading
              </button>
            </div>
          </section>

          {/* ---- charges & conditions ---- */}
          <section className={styles.card}>
            <h2>Charges &amp; conditions</h2>
            <p className={styles.hint}>
              These values fill the “Please note” points and the terms below, so you type each one
              once.
            </p>
            <div className={styles.grid3}>
              {PARAM_FIELDS.map(([key, label]) => (
                <Field label={label} key={key}>
                  <input
                    value={data.params[key] ?? ''}
                    inputMode={key === 'payee' || key === 'payableAt' ? 'text' : 'decimal'}
                    onChange={(event) => setParam(key, event.target.value)}
                  />
                </Field>
              ))}
            </div>

            <div className={styles.grid} style={{ marginTop: 16 }}>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={data.includeNotes}
                  onChange={(event) => setField('includeNotes', event.target.checked)}
                />
                <span>Include “Please note” points</span>
              </label>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={data.includeTerms}
                  onChange={(event) => setField('includeTerms', event.target.checked)}
                />
                <span>Include Terms &amp; Conditions</span>
              </label>
            </div>

            {data.includeNotes && (
              <details className={styles.details}>
                <summary>Edit “Please note” points ({data.notes.length})</summary>
                <div className={styles.detailsBody}>
                  {data.notes.map((note, index) => (
                    <div className={styles.itemBox} key={index}>
                      <div className={styles.itemHead}>
                        <span>Point {index + 1}</span>
                        <button
                          type="button"
                          className={`${styles.smallButton} ${styles.dangerButton}`}
                          onClick={() => removeListItem('notes', index)}
                        >
                          Remove
                        </button>
                      </div>
                      <textarea
                        value={note}
                        onChange={(event) => setListItem('notes', index, event.target.value)}
                        aria-label={`Note ${index + 1}`}
                      />
                    </div>
                  ))}
                  <div className={styles.addRow} style={{ marginTop: 0 }}>
                    <button type="button" className={styles.addButton} onClick={() => addListItem('notes', '')}>
                      + Add point
                    </button>
                  </div>
                </div>
              </details>
            )}

            {data.includeTerms && (
              <details className={styles.details}>
                <summary>Edit terms &amp; conditions ({data.terms.length})</summary>
                <div className={styles.detailsBody}>
                  {data.terms.map((term, index) => (
                    <div className={styles.itemBox} key={index}>
                      <div className={styles.itemHead}>
                        <span>Term {index + 1}</span>
                        <button
                          type="button"
                          className={`${styles.smallButton} ${styles.dangerButton}`}
                          onClick={() => removeListItem('terms', index)}
                        >
                          Remove
                        </button>
                      </div>
                      <textarea
                        value={term}
                        onChange={(event) => setListItem('terms', index, event.target.value)}
                        aria-label={`Term ${index + 1}`}
                      />
                    </div>
                  ))}
                  <div className={styles.addRow} style={{ marginTop: 0 }}>
                    <button type="button" className={styles.addButton} onClick={() => addListItem('terms', '')}>
                      + Add term
                    </button>
                  </div>
                </div>
              </details>
            )}
          </section>

          {/* ---- signature ---- */}
          <section className={styles.card}>
            <h2>Signature &amp; footer</h2>
            <div className={styles.grid}>
              <Field label="Firm name">
                <input
                  value={data.firmName}
                  onChange={(event) => setField('firmName', event.target.value)}
                />
              </Field>
              <Field label="Signatory name">
                <input
                  value={data.signatoryName}
                  onChange={(event) => setField('signatoryName', event.target.value)}
                />
              </Field>
              <Field label="Mobile">
                <input
                  value={data.signatoryMobile}
                  inputMode="tel"
                  onChange={(event) => setField('signatoryMobile', event.target.value)}
                />
              </Field>
              <Field label="Page footer" wide>
                <textarea
                  value={data.footerText}
                  onChange={(event) => setField('footerText', event.target.value)}
                />
              </Field>
            </div>
          </section>
        </div>

        <aside className={styles.previewColumn}>
          <div className={styles.previewSticky}>
            <h2>
              Preview <span>A4 · exactly what you will print or download</span>
            </h2>
            <MobilePreview>
              <ScaledPreview>
                <QuotationDocument data={data} screen />
              </ScaledPreview>
            </MobilePreview>
          </div>
        </aside>
      </div>

      {portalReady &&
        createPortal(
          <div className={`${styles.exportPortal} quotation-portal`} aria-hidden="true">
            <QuotationDocument data={data} ref={exportRef} forExport />
          </div>,
          document.body
        )}
    </div>
  );
};

export default QuotationForm;
