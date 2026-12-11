import React from 'react';

import { convertAmountToWords } from '../utils/amountInWords';

import s from '../styles/InvoiceDocument.module.css';

/* Reference layout: plain typewriter-style DTDC franchisee tax invoice.
   Amounts are plain 2-decimal numbers (no commas), dates in the table are
   dd/mm/yy, everything is regular weight, rules are real "*" and "-" characters. */

const num = (v) => Number(v) || 0;
const money = (v) => num(v).toFixed(2);
const up = (v) => String(v || '').trim().toUpperCase();

function dmy(value, shortYear = false) {
  if (!value) return '';

  const [y, m, d] = String(value).slice(0, 10).split('-');

  if (!y || !m || !d) return String(value);

  return `${d}/${m}/${shortYear ? y.slice(2) : y}`;
}

// First two digits of a GSTIN are the state code (27 = Maharashtra).
const stateCode = (gstin) => {
  const code = String(gstin || '').trim().slice(0, 2);

  return /^\d{2}$/.test(code) ? code : '';
};

const stateWithCode = (state, gstin) =>
  [up(state), stateCode(gstin)].filter(Boolean).join(', ');

// A full-width rule made of real characters; it is clipped to the page width.
function Rule({ ch }) {
  return (
    <div className={s.rule} aria-hidden="true">
      {ch.repeat(400)}
    </div>
  );
}

export default function InvoiceDocument({ invoice }) {
  const { seller, billTo, lines } = invoice;
  const terms = invoice.terms || {};
  const rate = num(invoice.gstRate);

  const lineTotal = (l) =>
    num(l.freight) + num(l.oda) + num(l.riskSurcharge) + num(l.misc);

  const chargesTotal = num(invoice.freightTotal) + num(invoice.otherChargesTotal);
  const weightTotal = lines.reduce((sum, l) => sum + num(l.weightKg), 0);

  const sellerLocation = [
    up(seller.city),
    seller.pincode,
    stateWithCode(seller.state, seller.gstin),
  ]
    .filter(Boolean)
    .join(' ');

  const metaLeft = [
    `GST NO.      :${seller.gstin || ''}`,
    `Invoice No   : ${invoice.invoiceNo}`,
    `Invoice Date : ${dmy(invoice.invoiceDate)}`,
    '',
    `SAC Code     : ${terms.sacCode || ''}`,
  ].join('\n');

  const metaRight = [
    '',
    'Page : 1',
    ...(invoice.periodFrom
      ? [
          `  Period From: ${dmy(invoice.periodFrom)}`,
          `  Period To  : ${dmy(invoice.periodTo)}`,
        ]
      : []),
  ].join('\n');

  const billToText = [
    ` To :    ${up(billTo.name)}`,
    ...up(billTo.address)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => `    ${l}`),
    billTo.gstin
      ? `GST Number: ${billTo.gstin} ${up(billTo.state)} ${stateCode(billTo.gstin)}`.trim()
      : null,
  ]
    .filter((l) => l !== null)
    .join('\n');

  const pan = seller.gstin ? seller.gstin.slice(2, 12) : '';
  const placeOfSupply = stateWithCode(
    billTo.state || seller.state,
    billTo.gstin || seller.gstin
  );
  const bottomLine =
    (terms.checkedBy || 'E.& O.E.').padEnd(25) +
    `PAN No:${pan}`.padEnd(21) +
    `Place of Supply: ${placeOfSupply}`;

  const note =
    terms.chequeInstruction ||
    `NOTE: PLEASE ISSUE CHEQUE IN FAVOUR OF ${up(seller.name)}`;

  return (
    <article className={s.invoice} data-print-area>
      {invoice.status === 'cancelled' && <div className={s.cancelled}>CANCELLED</div>}

      <Rule ch="*" />

      <header className={s.center}>
        <div>{up(seller.name)}</div>
        {!invoice.hideFranchiseLine && <div>Authorised Franchisee of : DTDC Express Ltd.</div>}
        {seller.address && <div>{up(seller.address)}</div>}
        {sellerLocation && <div>{sellerLocation}</div>}
        {seller.phone && <div>Phone : {seller.phone}</div>}
        {seller.email && <div>E-Mail : {seller.email}</div>}
      </header>

      <Rule ch="-" />
      <div className={s.center}>{invoice.documentTitle || 'TAX INVOICE'}</div>

      <section className={s.meta}>
        <pre className={s.pre}>{metaLeft}</pre>
        <pre className={s.pre}>{metaRight}</pre>
      </section>

      <div className={s.gap} />
      <Rule ch="-" />
      <div className={s.codeRow}>Code :{billTo.clientCode || ''}</div>
      <pre className={s.pre}>{billToText}</pre>
      <Rule ch="-" />

      <table className={s.table}>
        <colgroup>
          <col style={{ width: '6%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '12%' }} />
        </colgroup>
        <thead>
          <tr>
            <th className={s.sl}>Sl</th>
            <th>Consignment<br />Number</th>
            <th>Booking<br />Date</th>
            <th>Destination<br />City</th>
            <th className={s.num}>Weight<br />Kgs/Gm</th>
            <th className={s.num}>Freight<br />Charges</th>
            <th className={s.num}>ODA+RS<br />+Misc<br />Charges</th>
            <th className={s.num}>Total</th>
            <th>RefNo</th>
          </tr>
          <tr><td colSpan={9} className={s.ruleCell}><Rule ch="-" /></td></tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.lineNo}>
              <td className={s.sl}>{line.lineNo}</td>
              <td>{line.consignmentNo}</td>
              <td>{dmy(line.bookingDate, true)}</td>
              <td>{up(line.destinationCity)}</td>
              <td className={s.num}>{num(line.weightKg).toFixed(3)}</td>
              <td />
              <td />
              <td className={s.num}>{money(lineTotal(line))}</td>
              <td>{line.referenceNo || ''}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={9} className={s.ruleCell}><Rule ch="-" /></td></tr>
          <tr>
            <td colSpan={3} />
            <td>Total</td>
            <td className={s.num}>{weightTotal.toFixed(3)}</td>
            <td />
            <td />
            <td className={s.num}>{money(chargesTotal)}</td>
            <td />
          </tr>
          <tr><td colSpan={9} className={s.ruleCell}><Rule ch="-" /></td></tr>
        </tfoot>
      </table>

      <section className={s.totals}>
        <span>TOTAL</span><span>{money(chargesTotal)}</span>
        <span>Fuel</span><span>{money(invoice.fuelSurcharge)}</span>
        <span>Taxable Value</span><span>{money(invoice.taxableValue)}</span>
        <span /><span>----------</span>
        {invoice.supplyType === 'none' ? null : invoice.supplyType === 'inter' ? (
          <>
            <span>IGST({rate.toFixed(2)}%)</span><span>{money(invoice.igst)}</span>
          </>
        ) : (
          <>
            <span>CGST({(rate / 2).toFixed(2)}%)</span><span>{money(invoice.cgst)}</span>
            <span>SGST({(rate / 2).toFixed(2)}%)</span><span>{money(invoice.sgst)}</span>
          </>
        )}
        {num(invoice.roundOff) !== 0 && (
          <>
            <span>Round Off</span><span>{money(invoice.roundOff)}</span>
          </>
        )}
        <span /><span>----------</span>
        <span>GRAND TOTAL</span><span>{money(invoice.total)}</span>
        <span /><span>----------</span>
      </section>

      <div className={s.words}>
        IN WORDS Rs. {convertAmountToWords(invoice.total)} only
      </div>
      <Rule ch="-" />

      <div className={s.noteRow}>
        <span>{note}</span>
        <span>For {up(seller.name)}</span>
      </div>
      <div className={s.signSpace} />
      <div className={s.signRight}>Authorised Signatory</div>
      <div className={s.checked}>Checked By</div>
      <pre className={s.pre}>{bottomLine}</pre>
      <Rule ch="*" />
    </article>
  );
}