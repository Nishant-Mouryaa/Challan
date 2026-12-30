import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import workspace from '../styles/challanWorkspace.module.css';
import styles from '../styles/weightSheet.module.css';
import WeightSheetPreview from './WeightSheetPreview';
import MobilePreview from './Layout/MobilePreview';
import WeightSheetClientSelector from './WeightSheetClientSelector';
import { authenticatedFetch } from '../lib/supabaseClient';
import {
  DEFAULT_MIN_CHARGEABLE,
  DEFAULT_RATE_PER_KG,
  MAX_BOXES,
  MAX_BOXES_ONE_PAGE,
  VOLUMETRIC_DIVISOR,
  clampBoxCount,
  computeRow,
  emptyRow,
  generateSheetNo,
  isNumericInput,
  todayIso,
} from '../utils/weightSheet';

const PRINT_CLASS = 'printing-weight-sheet';
const CELL_FIELDS = ['actual', 'l', 'w', 'h', 'chargeable'];
const LEGACY_DEFAULT_MIN_CHARGEABLE = 35;

// `initialData` is a saved sheet (from /api/weight-sheets) when reopening one to edit.
const WeightSheetForm = ({ initialData = null }) => {
  const [date, setDate] = useState(initialData?.date || '');
  const [location, setLocation] = useState(initialData?.location || '');
  const [clientId, setClientId] = useState(initialData?.clientId || null);
  const [clientName, setClientName] = useState(initialData?.clientName || '');
  const [boxesInput, setBoxesInput] = useState(String(initialData?.boxCount || 1));
  // 'enter' = type details here, 'pen' = blank sheet to fill by hand
  const [mode, setMode] = useState(initialData?.mode === 'pen' ? 'pen' : 'enter');
  const [showVol, setShowVol] = useState(initialData?.showVol ?? true);
  const [showCharge, setShowCharge] = useState(initialData?.showCharge ?? true);
  const isLegacyDefaultMinimum =
    Number(initialData?.minCharge) === LEGACY_DEFAULT_MIN_CHARGEABLE &&
    (initialData?.ratePerKg === null || initialData?.ratePerKg === undefined);
  const initialMinCharge = isLegacyDefaultMinimum
    ? DEFAULT_MIN_CHARGEABLE
    : initialData?.minCharge ?? DEFAULT_MIN_CHARGEABLE;
  const [minCharge, setMinCharge] = useState(String(initialMinCharge));
  const [ratePerKg, setRatePerKg] = useState(
    String(initialData?.ratePerKg ?? DEFAULT_RATE_PER_KG)
  );
  const [rows, setRows] = useState(initialData?.rows || []);
  const [editingChargeable, setEditingChargeable] = useState(null);
  const [portalReady, setPortalReady] = useState(false);

  const [savedId, setSavedId] = useState(initialData?.id || null);
  const [sheetNo, setSheetNo] = useState(initialData?.sheetNo || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });

  // Set on the client only, so the server's date (UTC) can't disagree with the user's local day.
  useEffect(() => {
    if (!initialData) setDate(todayIso());
    setPortalReady(true);
  }, [initialData]);

  // While printing, the print stylesheet hides the app and shows only the sheet.
  // Listening to the browser events also covers Ctrl/Cmd+P, not just the Print button.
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

  const boxCount = clampBoxCount(boxesInput);
  const rawCount = parseInt(boxesInput, 10);
  const overLimit = Number.isFinite(rawCount) && rawCount > MAX_BOXES;

  // Rows beyond the current box count stay in state, so lowering and raising the count loses nothing.
  const visibleRows = Array.from({ length: boxCount }, (_, index) => rows[index] || emptyRow());
  const computedRows = visibleRows.map((row) => computeRow(row, minCharge));
  const hasEnteredData = rows.some((row) => CELL_FIELDS.some((field) => row[field] !== ''));

  const updateRow = (index, field, value) => {
    if (!isNumericInput(value)) return;
    setRows((previous) => {
      const next = previous.slice();
      while (next.length <= index) next.push(emptyRow());
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const copyRowDown = (index) => {
    setRows((previous) => {
      const next = previous.slice();
      while (next.length <= index + 1) next.push(emptyRow());
      const { actual, l, w, h } = next[index];
      next[index + 1] = { ...emptyRow(), actual, l, w, h };
      return next;
    });
  };

  const clearBoxes = () => {
    if (hasEnteredData && !window.confirm('Clear all the box details you have entered?')) return;
    setRows([]);
  };

  // Enter jumps to the same column on the next row, so a column can be typed down quickly.
  const handleCellKeyDown = (event, index, field) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    document.querySelector(`[data-cell="${index + 1}-${field}"]`)?.focus();
  };

  const handleSave = async () => {
    if (!savedId && !clientId) {
      setNotice({ type: 'error', text: 'Select the client for this weight sheet before saving.' });
      return;
    }
    if (!location.trim()) {
      setNotice({ type: 'error', text: 'Enter a location or address before saving.' });
      return;
    }
    if (boxCount < 1) {
      setNotice({ type: 'error', text: 'Enter at least 1 box before saving.' });
      return;
    }

    const number = sheetNo || generateSheetNo();
    const payload = {
      sheetNo: number,
      date,
      location: location.trim(),
      clientId,
      clientName,
      boxCount,
      mode,
      showVol,
      showCharge,
      minCharge,
      ratePerKg,
      rows: visibleRows,
    };

    setSaving(true);
    setNotice({ type: '', text: '' });
    try {
      const response = await authenticatedFetch(
        savedId ? `/api/weight-sheets/${savedId}` : '/api/weight-sheets',
        {
          method: savedId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Unable to save this sheet. Please try again.');

      setSavedId(data.id);
      setSheetNo(data.sheetNo || number);
      setNotice({
        type: 'success',
        text: savedId ? 'Changes saved.' : `Saved as ${data.sheetNo || number}.`,
      });
    } catch (error) {
      console.error('Error saving weight sheet:', error);
      setNotice({ type: 'error', text: error.message || 'Unable to save this sheet.' });
    } finally {
      setSaving(false);
    }
  };

  // After saving, start a fresh sheet without overwriting the one just saved.
  const startNewSheet = () => {
    setSavedId(null);
    setSheetNo('');
    setDate(todayIso());
    setLocation('');
    setClientId(null);
    setClientName('');
    setBoxesInput('1');
    setRows([]);
    setNotice({ type: '', text: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrint = () => {
    document.body.classList.add(PRINT_CLASS);
    window.print();
  };

  const sheetProps = {
    date,
    location,
    boxCount,
    rows: visibleRows,
    mode,
    showVol,
    showCharge,
    minCharge,
    ratePerKg,
  };

  const renderCellInput = (index, field, label, extra = {}) => (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={`Box ${index + 1} ${label}`}
      data-cell={`${index}-${field}`}
      value={visibleRows[index][field]}
      onChange={(event) => updateRow(index, field, event.target.value)}
      onKeyDown={(event) => handleCellKeyDown(event, index, field)}
      className={styles.cellInput}
      {...extra}
    />
  );

  return (
    <div className={workspace.page}>
      <header className={workspace.pageHeader}>
        <div>
          <div className={workspace.eyebrow}>SHIPPING TOOLS</div>
          <h1>Weight &amp; dimensions sheet</h1>
          <p>
            Record each box&apos;s weight and size, then print the sheet — or print it blank and fill it in by pen.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/view-weight-sheets" className={`${workspace.button} ${workspace.secondaryButton}`}>
            Saved sheets
          </Link>
          <button
            type="button"
            className={`${workspace.button} ${workspace.secondaryButton}`}
            onClick={handleSave}
            disabled={saving || boxCount < 1}
          >
            {saving ? 'Saving…' : savedId ? 'Save changes' : 'Save'}
          </button>
          <button
            type="button"
            className={`${workspace.button} ${workspace.primaryButton}`}
            onClick={handlePrint}
            disabled={boxCount < 1}
          >
            Print sheet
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
            <>
              {' '}
              <button type="button" className={styles.linkButton} onClick={startNewSheet}>
                Start a new sheet
              </button>
            </>
          )}
        </div>
      )}

      <div className={styles.topGrid}>
        <section className={styles.card} aria-labelledby="ws-details">
          <h2 id="ws-details" className={styles.cardTitle}>Sheet details</h2>
          <div className={styles.fields}>
              <WeightSheetClientSelector
              selectedClientId={clientId}
                selectedClientName={clientName}
              onSelect={(client) => {
                setClientId(client?.id || null);
                setClientName(client?.name || '');
              }}
            />
            <div className={styles.field}>
              <label htmlFor="ws-date">Date</label>
              <input id="ws-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label htmlFor="ws-location">Location / address</label>
              <input
                id="ws-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Ahmedabad - 380015"
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="ws-boxes">No. of boxes</label>
              <input
                id="ws-boxes"
                type="text"
                inputMode="numeric"
                value={boxesInput}
                onChange={(e) => setBoxesInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                aria-describedby="ws-boxes-hint"
              />
              <span
                id="ws-boxes-hint"
                className={
                  overLimit || boxCount < 1 || boxCount > MAX_BOXES_ONE_PAGE
                    ? styles.hintError
                    : styles.hint
                }
              >
                {overLimit
                  ? `A sheet holds up to ${MAX_BOXES} boxes, so ${MAX_BOXES} are shown.`
                  : boxCount < 1
                    ? 'Enter at least 1 box.'
                    : boxCount > MAX_BOXES_ONE_PAGE
                      ? `Up to ${MAX_BOXES_ONE_PAGE} boxes fit on one A4 page. This sheet will print on two pages.`
                      : `Up to ${MAX_BOXES_ONE_PAGE} boxes fit on one A4 page.`}
              </span>
            </div>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="ws-mode">
          <h2 id="ws-mode" className={styles.cardTitle}>How will it be filled?</h2>
          <div className={styles.modeList} role="radiogroup" aria-labelledby="ws-mode">
            <label className={`${styles.modeOption} ${mode === 'enter' ? styles.modeActive : ''}`}>
              <input
                type="radio"
                name="ws-fill-mode"
                checked={mode === 'enter'}
                onChange={() => setMode('enter')}
              />
              <span>
                <strong>Enter details in the system</strong>
                <small>Type weights and sizes here. Volumetric and chargeable weight are worked out for you.</small>
              </span>
            </label>
            <label className={`${styles.modeOption} ${mode === 'pen' ? styles.modeActive : ''}`}>
              <input
                type="radio"
                name="ws-fill-mode"
                checked={mode === 'pen'}
                onChange={() => setMode('pen')}
              />
              <span>
                <strong>Print a blank sheet to fill by pen</strong>
                <small>Date, location and numbered rows are ready. Weights and sizes are left empty.</small>
              </span>
            </label>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="ws-print">
          <h2 id="ws-print" className={styles.cardTitle}>Print options</h2>
          <div className={styles.checkList}>
            <label className={styles.check}>
              <input type="checkbox" checked={showVol} onChange={(e) => setShowVol(e.target.checked)} />
              <span>Show Vol. Weight column</span>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={showCharge} onChange={(e) => setShowCharge(e.target.checked)} />
              <span>Show Chargeable Weight column</span>
            </label>
          </div>
          <p className={styles.hint}>Untick a column to leave it off the printed sheet.</p>
        </section>
      </div>

      {mode === 'enter' && (
        <section className={`${styles.card} ${styles.wideCard}`} aria-labelledby="ws-boxes-card">
          <div className={styles.cardHeadRow}>
            <h2 id="ws-boxes-card" className={styles.cardTitle}>Box details</h2>
            <div className={styles.minField}>
              <label htmlFor="ws-min">Minimum chargeable weight per box (kg)</label>
              <input
                id="ws-min"
                type="text"
                inputMode="decimal"
                value={minCharge}
                onChange={(e) => isNumericInput(e.target.value) && setMinCharge(e.target.value)}
              />
            </div>
            <div className={styles.minField}>
              <label htmlFor="ws-rate">Rate per kg (₹)</label>
              <input
                id="ws-rate"
                type="text"
                inputMode="decimal"
                value={ratePerKg}
                onChange={(e) => isNumericInput(e.target.value) && setRatePerKg(e.target.value)}
              />
            </div>
          </div>
          <p className={styles.hint}>
            Vol. weight = L × W × H ÷ {VOLUMETRIC_DIVISOR}. Each box is charged at the highest of the minimum above,
            its actual weight and its vol. weight, rounded up to the next whole kg. Chargeable weight cannot be lower
            than that calculation. The total cost is chargeable weight × the rate above. Press Enter to move down a
            column.
          </p>

          {boxCount < 1 ? (
            <p className={styles.hintError}>Enter the number of boxes above to start adding details.</p>
          ) : (
            <div className={styles.gridWrap}>
              <table className={styles.gridTable}>
                <thead>
                  <tr>
                    <th scope="col">Sr.</th>
                    <th scope="col">Actual (kg)</th>
                    <th scope="col">L (cm)</th>
                    <th scope="col">W (cm)</th>
                    <th scope="col">H (cm)</th>
                    <th scope="col">Vol. weight</th>
                    <th scope="col">Chargeable (kg)</th>
                    <th scope="col"><span className={styles.srOnly}>Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row, index) => {
                    const result = computedRows[index];
                    const chargeableValue =
                      editingChargeable === index
                        ? row.chargeable || (result.chargeable === null ? '' : String(result.chargeable))
                        : result.chargeable !== null
                          ? String(result.chargeable)
                          : '';
                    return (
                      <tr key={index}>
                        <td className={styles.srCell}><span className={styles.mobileBoxLabel}>Box </span>{index + 1}</td>
                        <td data-field="actual"><span className={styles.mobileLabel}>Actual weight (kg)</span>{renderCellInput(index, 'actual', 'actual weight')}</td>
                        <td data-field="dimension"><span className={styles.mobileLabel}>Length (cm)</span>{renderCellInput(index, 'l', 'length')}</td>
                        <td data-field="dimension"><span className={styles.mobileLabel}>Width (cm)</span>{renderCellInput(index, 'w', 'width')}</td>
                        <td data-field="dimension"><span className={styles.mobileLabel}>Height (cm)</span>{renderCellInput(index, 'h', 'height')}</td>
                        <td className={styles.calcCell}>
                          <span className={styles.mobileLabel}>Vol. weight (kg)</span>
                          {result.vol !== null ? result.vol.toFixed(2) : '—'}
                        </td>
                        <td>
                          <span className={styles.mobileLabel}>Chargeable (kg)</span>
                          {renderCellInput(index, 'chargeable', 'chargeable weight', {
                            value: chargeableValue,
                            className: `${styles.cellInput} ${result.overridden ? styles.cellOverridden : ''}`,
                            onFocus: (event) => {
                              setEditingChargeable(index);
                              if (!row.chargeable) event.currentTarget.select();
                            },
                            onBlur: () => setEditingChargeable(null),
                            title: result.overridden
                              ? 'A manually entered weight can increase, but not lower, the calculated chargeable weight. Clear this cell to use the automatic value.'
                              : undefined,
                          })}
                        </td>
                        <td>
                          {index < boxCount - 1 && (
                            <button
                              type="button"
                              className={styles.rowButton}
                              onClick={() => copyRowDown(index)}
                              title={`Copy box ${index + 1}'s weight and size to box ${index + 2}`}
                            >
                              Copy ↓
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.cardFootRow}>
            <button
              type="button"
              className={`${workspace.button} ${workspace.secondaryButton}`}
              onClick={clearBoxes}
              disabled={!hasEnteredData}
            >
              Clear box details
            </button>
          </div>
        </section>
      )}

      <section className={`${styles.card} ${styles.wideCard}`} aria-labelledby="ws-preview">
        <h2 id="ws-preview" className={styles.cardTitle}>Preview</h2>
        <MobilePreview>
          <div className={styles.previewScroll}>
            <WeightSheetPreview {...sheetProps} />
          </div>
        </MobilePreview>
      </section>

      {/* A second copy that is only visible when printing, placed outside the app layout so it paginates cleanly. */}
      {portalReady &&
        createPortal(
          <div className="weight-sheet-portal" style={{ display: 'none' }}>
            <WeightSheetPreview {...sheetProps} forPrint />
          </div>,
          document.body
        )}
    </div>
  );
};

export default WeightSheetForm;
