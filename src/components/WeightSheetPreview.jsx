import React from 'react';
import styles from '../styles/weightSheet.module.css';
import {
  computeRow,
  fitRowMetrics,
  formatPlain,
  formatSheetDate,
  sheetTotals,
  toNumber,
} from '../utils/weightSheet';
import { formatCurrency } from '../utils/formatters';

/**
 * The sheet itself, used for the on-screen preview and for printing.
 *
 * mode "enter": cells are filled from `rows`, with vol. and chargeable weight calculated.
 * mode "pen":   rows are numbered but every other cell is left empty to write in by hand.
 *
 * Only plain text is rendered here (no inputs), because the app's print stylesheet hides form fields.
 */
const WeightSheetPreview = ({
  date,
  location,
  boxCount,
  rows,
  mode,
  showVol,
  showCharge,
  minCharge,
  ratePerKg,
  forPrint = false,
  rowOffset = 0,
  totalsRows = rows,
  showTotals = true,
  layoutBoxCount = boxCount,
}) => {
  const filled = mode === 'enter';
  // Row height and text size shrink with the box count so the whole sheet fits one A4 page.
  const { rowMm, fontPt } = fitRowMetrics(layoutBoxCount, mode);
  const columns = 5 + (showVol ? 1 : 0) + (showCharge ? 1 : 0);
  // The total sits in the last column; if Chargeable is hidden it spans two so it stays readable.
  const valueSpan = showCharge ? 1 : 2;
  const labelSpan = columns - valueSpan;

  const computed = rows.map((row) => computeRow(row, minCharge));
  const totals = sheetTotals(totalsRows.map((row) => computeRow(row, minCharge)));
  const totalValue = showCharge ? totals.chargeable : totals.actual;
  const rate = toNumber(ratePerKg);
  const totalCost =
    filled && totals.hasData && rate !== null
      ? formatCurrency(totals.chargeable * rate)
      : '';

  let totalLabel = 'Total -';
  if (filled) totalLabel = showCharge ? 'Total chargeable (kg) -' : 'Total actual (kg) -';

  return (
    <div
      className={`${styles.paper} ${forPrint ? styles.paperPrint : styles.paperScreen}`}
      style={{ '--row-h': `${rowMm}mm`, '--cell-font': `${fontPt}pt` }}
    >
      <div className={styles.sheetBox}>
        <div className={styles.title} data-weight-pdf-text>Shipment Weight &amp; Dimensions</div>

        <div className={styles.meta}>
          <span className={styles.metaLocation} data-weight-pdf-text>Location - {location.trim()}</span>
          <span className={styles.metaBoxes} data-weight-pdf-text>No. of Boxes - {boxCount}</span>
          <span className={styles.metaDate} data-weight-pdf-text>Date - {formatSheetDate(date)}</span>
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.srCol}>Sr. No.</th>
              <th>Actual Weight (kg)</th>
              <th>L (cm)</th>
              <th>W (cm)</th>
              <th>H (cm)</th>
              {showVol && <th>Vol. Weight</th>}
              {showCharge && <th>Chargeable Weight</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const result = computed[index];
              return (
                <tr key={index} className={filled ? styles.rowFilled : styles.rowPen}>
                  <td>{rowOffset + index + 1}</td>
                  <td>{filled ? formatPlain(row.actual) : ''}</td>
                  <td>{filled ? formatPlain(row.l) : ''}</td>
                  <td>{filled ? formatPlain(row.w) : ''}</td>
                  <td>{filled ? formatPlain(row.h) : ''}</td>
                  {showVol && (
                    <td>{filled && result.vol !== null ? result.vol.toFixed(2) : ''}</td>
                  )}
                  {showCharge && (
                    <td>
                      {filled && result.chargeable !== null ? String(result.chargeable) : ''}
                    </td>
                  )}
                </tr>
              );
            })}

            {showTotals && <>
            <tr className={filled ? styles.rowFilled : styles.rowPen}>
              <td colSpan={labelSpan} className={styles.footLabel}>{totalLabel}</td>
              <td colSpan={valueSpan} className={styles.footValue}>
                {filled && totals.hasData
                  ? showCharge
                    ? String(totalValue)
                    : totalValue.toFixed(2)
                  : ''}
              </td>
            </tr>
            <tr className={filled ? styles.rowFilled : styles.rowPen}>
              <td colSpan={labelSpan} className={styles.footLabel}>Total cost -</td>
              <td colSpan={valueSpan} className={styles.footValue}>{totalCost}</td>
            </tr>
            </>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default WeightSheetPreview;
