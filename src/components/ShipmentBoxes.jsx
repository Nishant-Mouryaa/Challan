import React from 'react';

import s from '../styles/invoiceWorkspace.module.css';

import {
  MAX_BOXES,
  VOL_DIVISOR_OPTIONS,
  boxChargeable,
  boxVolWeight,
  deriveShipmentTotals,
  unassignedItems,
} from '../utils/shipmentBoxes';
import { isNumericInput } from '../utils/weightSheet';

const kg = (value) => (value === null || value === undefined ? '—' : `${value}`);

/**
 * Box list for an international invoice. Totals for packages, net/gross weight and
 * dimensional weight come from here and feed the invoice, packing list, certificate and SLI.
 */
const ShipmentBoxes = ({
  boxes = [],
  items = [],
  divisor = 5000,
  onAdd,
  onUpdate,
  onRemove,
  onDivisorChange,
  disabled = false,
}) => {
  const totals = deriveShipmentTotals(boxes, divisor);
  const loose = unassignedItems(boxes, items);

  const edit = (index, key) => (event) => {
    const value = event.target.value;
    if (value !== '' && !isNumericInput(value)) return;
    onUpdate(index, { [key]: value });
  };

  return (
    <div className={s.boxEditor}>
      <div className={s.boxToolbar}>
        <label className={s.boxDivisor}>
          Volumetric divisor
          <select
            value={divisor}
            onChange={(event) => onDivisorChange(event.target.value)}
            disabled={disabled}
          >
            {VOL_DIVISOR_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <span className={s.boxHint}>
          Vol. weight = L × W × H (cm) ÷ {divisor}. Chargeable = higher of actual and volumetric,
          rounded up.
        </span>
      </div>

      {boxes.length === 0 ? (
        <p className={s.boxEmpty}>
          No boxes yet. Add the boxes in this shipment and the package count, net/gross weight and
          dimensional weight are filled in for you on every document. Until then you can type the
          totals below by hand.
        </p>
      ) : (
        <div className={s.boxTableWrap}>
          <table className={s.boxTable}>
            <thead>
              <tr>
                <th>Box</th>
                <th>L (cm)</th>
                <th>W (cm)</th>
                <th>H (cm)</th>
                <th>Gross (kg)</th>
                <th>Net (kg)</th>
                <th>Vol. (kg)</th>
                <th>Chargeable</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {boxes.map((box, index) => (
                <tr key={`${box.no}-${index}`}>
                  <th scope="row"><span className={s.boxMobileLabel}>Box </span>{box.no}</th>
                  {['l', 'w', 'h', 'gross', 'net'].map((key) => (
                    <td key={key} data-field={key}>
                      <span className={s.boxMobileLabel}>
                        {{ l: 'Length (cm)', w: 'Width (cm)', h: 'Height (cm)', gross: 'Gross (kg)', net: 'Net (kg)' }[key]}
                      </span>
                      <input
                        inputMode="decimal"
                        value={box[key] ?? ''}
                        onChange={edit(index, key)}
                        disabled={disabled}
                        aria-label={`Box ${box.no} ${key === 'l' ? 'length' : key === 'w' ? 'width' : key === 'h' ? 'height' : key === 'gross' ? 'gross weight' : 'net weight'}`}
                      />
                    </td>
                  ))}
                  <td className={s.boxCalc}><span className={s.boxMobileLabel}>Vol. (kg)</span>{kg(boxVolWeight(box, divisor))}</td>
                  <td className={s.boxCalc}><span className={s.boxMobileLabel}>Chargeable (kg)</span>{kg(boxChargeable(box, divisor))}</td>
                  <td className={s.boxActions}>
                    <button
                      type="button"
                      className={s.boxIconButton}
                      onClick={() =>
                        onAdd({ l: box.l, w: box.w, h: box.h, gross: box.gross, net: box.net })
                      }
                      disabled={disabled || boxes.length >= MAX_BOXES}
                      title={`Add another box like box ${box.no}`}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className={s.boxIconButton}
                      onClick={() => onRemove(index)}
                      disabled={disabled}
                      title={`Remove box ${box.no}`}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr>
                  <th scope="row">{boxes.length === 1 ? '1 box' : `${boxes.length} boxes`}</th>
                  <td colSpan={3} />
                  <td>{totals.grossWeight || '—'}</td>
                  <td>{totals.netWeight || '—'}</td>
                  <td />
                  <td>{kg(totals.chargeableWeight)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {boxes.length > 0 && totals && (
        <div className={s.boxMobileTotals}>
          <strong>{boxes.length} {boxes.length === 1 ? 'box' : 'boxes'}</strong>
          <span>Gross {totals.grossWeight || '—'} kg</span>
          <span>Net {totals.netWeight || '—'} kg</span>
          <span>Chargeable {kg(totals.chargeableWeight)} kg</span>
        </div>
      )}

      <button
        type="button"
        className={s.secondaryButton}
        onClick={() => onAdd()}
        disabled={disabled || boxes.length >= MAX_BOXES}
      >
        + Add a box
      </button>

      {loose.length > 0 && (
        <p className={s.boxWarning} role="status">
          {loose.length === 1 ? '1 line item is' : `${loose.length} line items are`} not packed in
          any box. Choose a box on each item so the invoice groups them correctly.
        </p>
      )}
    </div>
  );
};

export default ShipmentBoxes;
