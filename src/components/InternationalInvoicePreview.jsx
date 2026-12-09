import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import m from '../styles/challan.module.css';   // modal / buttons (already exists)
import s from '../styles/invoice.module.css';   // new file below
import { formatDate } from '../utils/formatters';
import { amountToWords } from '../utils/amountInWords';
import { CURRENCIES, currencyName, formatMoney } from '../data/currencies';
import { boxNoteLines } from '../utils/shipmentBoxes';
import {
  downloadTextPdf,
  UnsupportedPdfTextError,
} from '../utils/textPdf';
// all values in mm
const LETTERHEAD_MARGINS = { top: 55, bottom: 30, left: 15, right: 15 }; // pre-printed paper
const PLAIN_MARGINS      = { top: 14, bottom: 14, left: 15, right: 15 }; // blank paper / PDF

// pagination constants
const MM = 96 / 25.4;          // css px per mm
const BORDER_PX = 2.5;         // outer box border
const SHEET_H_MM = 296;        // printable sheet height
const SAFETY_MM = 3;           // never fill to the very last millimetre
const FIRST_GAP_MM = 13;       // gap under the table head on page 1 (original layout)
const CONT_GAP_MM = 2;         // gap under the table head on later pages


const printCss = `
@media print {
  @page { size: A4; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(#invoice-print-root) { display: none !important; }
}
`;

const DEFAULT_SHIPMENT_NOTE =
  'THIS SHIPMENT HAS NO COMMERCIAL VALUE\nTHE VALUE MENTIONED IS FOR CUSTOMS PURPOSE ONLY';
const InternationalInvoicePreview = ({ invoiceData, onClose }) => {
  const printRef = useRef();
  const measureRef = useRef();
  const [useLetterhead, setUseLetterhead] = useState(true);
  const [pages, setPages] = useState(null);
  const [fontTick, setFontTick] = useState(0);

  const mg = useLetterhead ? LETTERHEAD_MARGINS : PLAIN_MARGINS;
  const items = invoiceData.items || [];
  const totalAmount = invoiceData.totalAmount || 0;
  const consignor = invoiceData.consignorDetails || {};
  const consignee = invoiceData.consigneeDetails || {};
  const currency = invoiceData.currencyCode || '';
  // 1,250,000.00 for USD/EUR..., 12,50,000.00 only for INR
  const fmt = (n) => formatMoney(n, currency);
  // commercial invoices must not fall back to the "no commercial value" note
  const shipmentNote =
    invoiceData.mode === 'commercial'
      ? invoiceData.shipmentNotes || ''
      : invoiceData.shipmentNotes || DEFAULT_SHIPMENT_NOTE;

  const boxList = invoiceData.boxes || [];
  const divisor = invoiceData.volDivisor || 5000;
  // with a box list the weights come from the boxes, not from each line item
  const hasNote = (i) =>
    i.returnOrder || (!boxList.length && (i.actualWeight || i.volWeight));
  // the box a group of items is packed in (a single box needs no item assignment)
  const boxFor = (key) =>
    boxList.find((b) => String(b.no) === String(key ?? '')) ||
    (boxList.length === 1 ? boxList[0] : null);

  // group items by box, keep first-seen order, number continuously
  const { units, multiBox, singleBox } = useMemo(() => {
    const groups = [];
    items.forEach((item) => {
      const key = item.boxNo ?? '';
      let g = groups.find((x) => x.key === key);
      if (!g) {
        g = { key, items: [] };
        groups.push(g);
      }
      g.items.push(item);
    });
    let sr = 0;
    groups.forEach((g) => {
      g.rows = g.items.map((item) => ({ ...item, sr: ++sr }));
    });
    const multi = groups.length > 1;

    // flat list of row "units" - each unit is one printed table row
    const list = [];
    groups.forEach((g) => {
      if (multi) list.push({ type: 'box', label: g.key ? `BOX ${g.key}` : 'OTHER ITEMS' });
      g.rows.forEach((item) => list.push({ type: 'item', item }));
      const box = boxFor(g.key);
      if (multi && (g.rows.some(hasNote) || boxNoteLines(box, divisor).length)) {
        list.push({ type: 'notes', rows: g.rows, box });
      }
    });
    return { units: list, multiBox: multi, singleBox: multi ? null : boxFor(groups[0]?.key) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceData.items, invoiceData.boxes, invoiceData.volDivisor]);

  // single-box notes live at the bottom of the table on the last page
  const finalNotesList = multiBox ? [] : items.filter(hasNote);
  const finalBox = multiBox ? null : singleBox;
  const hasFinalNotes = finalNotesList.length > 0 || boxNoteLines(finalBox, divisor).length > 0;

  // re-measure once fonts are ready (text widths change row heights)
  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => setFontTick((t) => t + 1));
    }
  }, []);

  // ---------- measure every row, then split into pages ----------
  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const h = (k) =>
      root.querySelector(`[data-m="${k}"]`)?.getBoundingClientRect().height || 0;
    const rowH = [...root.querySelectorAll('[data-m="row"]')].map(
      (el) => el.getBoundingClientRect().height
    );

    const avail =
      (SHEET_H_MM - mg.top - mg.bottom - SAFETY_MM) * MM - 2 * BORDER_PX;
    const tableHead = h('tableHead');
    const contBar = h('contBar');
    const foot = h('foot');
    const notesH = h('finalNotes');
    const firstBase = avail - h('headFull') - tableHead - FIRST_GAP_MM * MM;
    const contBase = avail - h('headCont') - tableHead - CONT_GAP_MM * MM;

    const n = units.length;
    const out = [];
    let i = 0;
    if (n === 0) out.push({ start: 0, end: 0, last: true });
    while (i < n) {
      const isFirst = out.length === 0;
      const base = isFirst ? firstBase : contBase;
      const capLast = base - foot - notesH;
      const capMid = base - contBar;

      let rest = 0;
      for (let k = i; k < n; k++) rest += rowH[k];
      if (rest <= capLast) {
        out.push({ start: i, end: n, last: true });
        break;
      }

      let used = 0;
      let j = i;
      while (j < n && used + rowH[j] <= capMid) {
        used += rowH[j];
        j++;
      }
      // never leave the grand total alone on a page: carry at least one row over
      if (j >= n) j = n - 1;
      // never end a page on a "BOX x" title row - keep it with its first item
      while (j > i + 1 && units[j - 1].type === 'box') j--;
      if (j <= i) j = i + 1; // guarantee progress even for a giant row
      out.push({ start: i, end: j, last: false });
      i = j;
    }
    setPages(out);
  }, [invoiceData, useLetterhead, fontTick, units]); // eslint-disable-line react-hooks/exhaustive-deps

  if (typeof document === 'undefined') return null;

  const renderNotes = (list, box = null) => (
    <>
      {list.filter(hasNote).map((item, i) => (
        <div key={i} className={s.noteBlock}>
          {item.returnOrder && (
            <div className={s.noteMain}>RETURN ORDER #{item.returnOrder}</div>
          )}
          {!boxList.length && item.actualWeight && (
            <div className={s.noteLine}>Actual Weight : {item.actualWeight}</div>
          )}
          {!boxList.length && item.volWeight && (
            <div className={s.noteLine}>Vol Weight : {item.volWeight}</div>
          )}
        </div>
      ))}
      {boxNoteLines(box, divisor).length > 0 && (
        <div className={s.noteBlock}>
          {boxNoteLines(box, divisor).map((line) => (
            <div key={line} className={s.noteLine}>{line}</div>
          ))}
        </div>
      )}
    </>
  );

  const emptyCells = (descContent = null, descClass = '') => (
    <>
      <div className={s.cell} />
      <div className={`${s.cell} ${s.cHsn}`} />
      <div className={`${s.cell} ${s.c2} ${descClass}`}>{descContent}</div>
      <div className={`${s.cell} ${s.c3}`} />
      <div className={`${s.cell} ${s.c4}`} />
      <div className={`${s.cell} ${s.c5}`} />
    </>
  );

  const renderUnit = (u, key, measure) => {
    const dm = measure ? { 'data-m': 'row' } : {};
    if (u.type === 'box') {
      return (
        <div key={key} {...dm} className={`${s.gridRow} ${s.boxRow}`}>
          {emptyCells(u.label, s.boxTitle)}
        </div>
      );
    }
    if (u.type === 'notes') {
      return (
        <div key={key} {...dm} className={`${s.gridRow} ${s.boxNotesRow}`}>
          {emptyCells(renderNotes(u.rows, u.box))}
        </div>
      );
    }
    const item = u.item;
    return (
      <div key={key} {...dm} className={`${s.gridRow} ${s.itemRow}`}>
        <div className={`${s.cell} ${s.cCenter}`}>{item.sr}</div>
        <div className={`${s.cell} ${s.cHsn} ${s.cCenter}`}>{item.hsnCode}</div>
        <div className={`${s.cell} ${s.c2}`}>
          {item.description}
          {item.details && <div className={s.pre}>{item.details}</div>}
        </div>
        <div className={`${s.cell} ${s.c3} ${s.cCenter}`}>{item.quantity}</div>
        <div className={`${s.cell} ${s.c4} ${s.cRight}`}>{fmt(item.ratePerPiece)}</div>
        <div className={`${s.cell} ${s.c5} ${s.cRight}`}>{fmt(item.amount)}</div>
      </div>
    );
  };

  // ---------- reusable blocks ----------
  const fullHeader = (
    <>
      {/* ---------- TOP: consignor / consignee | invoice info ---------- */}
      <div className={s.top}>
        <div className={s.topLeft}>
          <div className={s.consignorBlock}>
            <div className={s.bold}>CONSIGNOR</div>
            <div>{consignor.company}</div>
            <div>{consignor.address}</div>
            <div>{consignor.building}</div>
            <div>
              {consignor.area} , TEL NO :{consignor.phone}
            </div>
            {(consignor.idType || 'gstin') === 'gstin' ? (
              <div>GSTIN:{consignor.gstin}</div>
            ) : (
              <div>AADHAAR CARD NO:{consignor.aadhaar}</div>
            )}
          </div>

          <div className={s.consigneeBlock}>
            <div className={s.bold}>CONSIGNEE</div>
            <div>{consignee.name}</div>
            <div>{consignee.company}</div>
            <div className={s.pre}>{consignee.address}</div>
            <div>
              {consignee.city} ,{consignee.country}
            </div>
            <div>PHONE :{consignee.phone}</div>
          </div>
        </div>

        <div className={s.topRight}>
          <div className={`${s.r} ${s.r1}`}>
            <div className={s.center}>
              <span className={s.underline}>INVOICE NO. &amp; DATE</span>
            </div>
            <div className={s.center}>
              INVOICE NO:{invoiceData.invoiceNo}
              <span className={s.gap} />
              DATE:{formatDate(invoiceData.invoiceDate)}
            </div>
          </div>
          <div className={`${s.r} ${s.r2}`} />
          <div className={`${s.r} ${s.r3}`}>
            BUYER'S ORDER NO {invoiceData.buyersOrderNo}
          </div>
          <div className={`${s.r} ${s.r3}`}>OTHER REF {invoiceData.otherRef}</div>
          <div className={`${s.r} ${s.r5}`}>
            <div>BUYER (IF OTHER THAN CONSIGNEE)</div>
            <div className={s.pre}>{invoiceData.buyerIfOther}</div>
          </div>
          <div className={s.r6}>
            <div className={s.odCell}>
              <div className={s.odLabelOrigin}>ORIGIN</div>
              <div className={s.odValue}>{invoiceData.origin}</div>
            </div>
            <div className={s.odCell}>
              <div>DESTINATION</div>
              <div className={s.odValue}>{invoiceData.destination}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- SHIPMENT STRIP ---------- */}
      <div className={s.ship}>
        <div className={s.shipLeft}>
          <div className={s.sc} />
          <div className={`${s.sc} ${s.scCenter}`}>BY PR-CARRIER</div>
          <div className={s.sc} />
          <div className={s.sc} />
          <div className={s.sc}>PORT OF DISCHARGE</div>
          <div className={`${s.sc} ${s.scCenter}`}>FINAL DESTINATION</div>
          <div className={s.sc} />
          <div className={s.sc} />
          <div className={s.sc}>{invoiceData.portOfDischarge}</div>
          <div className={`${s.sc} ${s.scCenter}`}>{invoiceData.finalDestination}</div>
        </div>
        <div className={s.shipRight}>
          <div className={`${s.shipNote} ${s.pre}`}>{shipmentNote}</div>
          <div className={s.shipBlank} />
        </div>
      </div>
    </>
  );

  // compact header repeated on page 2, 3, ...
  const contHeader = (pageNo, total) => (
    <div className={s.contHead}>
      <div className={s.contLeft}>
        <div>
          <span className={s.bold}>CONSIGNOR : </span>
          {consignor.company}
        </div>
        <div>
          <span className={s.bold}>CONSIGNEE : </span>
          {[consignee.name, consignee.company].filter(Boolean).join(', ')}
          {consignee.country ? ` , ${consignee.country}` : ''}
        </div>
      </div>
      <div className={s.contRight}>
        <div>
          INVOICE NO: {invoiceData.invoiceNo}
          <span className={s.gap} />
          DATE: {formatDate(invoiceData.invoiceDate)}
        </div>
        <div className={s.bold}>
          PAGE {pageNo} OF {total}
          <span className={s.contTag}> (CONTINUED)</span>
        </div>
      </div>
    </div>
  );

  const tableHead = (
    <div className={`${s.gridRow} ${s.head}`}>
      <div className={`${s.hCell} ${s.hSr}`}>
        SR.
        <br />
        NO
      </div>
      <div className={`${s.hCell} ${s.hHsn} ${s.cHsn}`}>HSN CODE</div>
      <div className={`${s.hCell} ${s.hDesc} ${s.c2}`}>DESCRIPTION OF GOODS</div>
      <div className={`${s.hCell} ${s.c3} ${s.hTop}`}>QUANTITY</div>
      <div className={`${s.hCell} ${s.c4} ${s.hTop}`}>
        <div>RATE / PIECE</div>
        <div className={s.hCur}>{currency}</div>
      </div>
      <div className={`${s.hCell} ${s.c5} ${s.hTop}`}>
        <div className={s.hCenter}>AMOUNT</div>
        <div className={s.hCur}>{currency}</div>
      </div>
    </div>
  );

  const footAndDecl = (
    <>
      {/* ---------- TOTAL ---------- */}
      <div className={s.foot}>
        <div className={s.footLeft}>
          <div className={s.words}>
            (
            {amountToWords(totalAmount, {
              code: currency,
              name: invoiceData.currencyName || currencyName(currency),
              minor: CURRENCIES[currency]?.minor || '',
            })}
            )
          </div>
          <div className={s.blank} />
        </div>
        <div className={s.totalCell}>{fmt(totalAmount)}</div>
      </div>

      {/* ---------- DECLARATION ---------- */}
      <div className={s.decl}>
        <div className={s.declLeft}>
          <div>DECLARATION</div>
          <div>{invoiceData.declaration}</div>
        </div>
        <div className={s.declRight}>
          <div className={s.forLabel}>FOR</div>
          <div>{consignor.company}</div>
        </div>
      </div>
    </>
  );

  const continuedBar = (pageNo, total) => (
    <div className={s.contBar}>
      <span>CONTINUED ON NEXT PAGE...</span>
      <span>
        PAGE {pageNo} OF {total}
      </span>
    </div>
  );

  const handlePrint = () => window.print();

  const handleDownloadPDF = async () => {
    try {
      const sheets = Array.from(
        printRef.current.querySelectorAll('[data-sheet]')
      );
      const safeInvoiceNumber = String(invoiceData.invoiceNo || 'draft')
        .replace(/[\\/:*?"<>|]/g, '-');
      await downloadTextPdf(
        sheets.map((element) => ({ element })),
        `Invoice-${safeInvoiceNumber}.pdf`
      );
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert(
        error instanceof UnsupportedPdfTextError
          ? error.message
          : 'Error generating PDF. Please try again.'
      );
    }
  };

  const total = pages ? pages.length : 1;

  const modal = (
    <div id="invoice-print-root" className={m.modalOverlay}>
      <style>{printCss}</style>

      <div className={m.modalContent}>
        <button className={m.closeBtn} onClick={onClose}>✕</button>

        {/* ===== hidden measuring copy: same width + fonts as a real page ===== */}
        <div
          ref={measureRef}
          className={s.measureRoot}
          aria-hidden="true"
          style={{ width: `calc(${210 - mg.left - mg.right}mm - ${2 * BORDER_PX}px)` }}
        >
          <div data-m="headFull">{fullHeader}</div>
          <div data-m="headCont">{contHeader(2, 2)}</div>
          <div data-m="tableHead">{tableHead}</div>
          <div data-m="contBar">{continuedBar(1, 2)}</div>
          <div data-m="foot">{footAndDecl}</div>
          <div data-m="finalNotes">
            {hasFinalNotes && (
              <div className={`${s.gridRow} ${s.fillerRow}`} style={{ flex: 'none' }}>
                {emptyCells(renderNotes(finalNotesList, finalBox), s.notesCell)}
              </div>
            )}
          </div>
          {units.map((u, i) => renderUnit(u, i, true))}
        </div>

        {/* ================= A4 SHEETS ================= */}
        <div ref={printRef}>
          {(pages || []).map((pg, pi) => (
            <div
              key={pi}
              data-sheet
              className={s.sheet}
              style={{ padding: `${mg.top}mm ${mg.right}mm ${mg.bottom}mm ${mg.left}mm` }}
            >
              <div className={s.box}>
                {pi === 0 ? fullHeader : contHeader(pi + 1, total)}

                <div className={s.items}>
                  {tableHead}
                  <div className={s.itemsBody}>
                    <div
                      className={`${s.gridRow} ${s.gapRow}`}
                      style={{ height: `${pi === 0 ? FIRST_GAP_MM : CONT_GAP_MM}mm` }}
                    >
                      {emptyCells()}
                    </div>

                    {units.slice(pg.start, pg.end).map((u, k) => renderUnit(u, pg.start + k, false))}

                    {/* filler row keeps column lines running down */}
                    <div className={`${s.gridRow} ${s.fillerRow}`}>
                      {emptyCells(
                        pg.last && hasFinalNotes ? renderNotes(finalNotesList, finalBox) : null,
                        s.notesCell
                      )}
                    </div>
                  </div>
                </div>

                {pg.last ? footAndDecl : continuedBar(pi + 1, total)}
              </div>
            </div>
          ))}
        </div>

        <div className={m.buttonContainer}>
          <button onClick={handlePrint} className={m.printBtn}>🖨️ Print Invoice</button>
          <button
            onClick={handleDownloadPDF}
            className={m.downloadBtn}
            title="Searchable text PDF. Use Print Invoice to preserve the visual layout."
          >
            📥 Download PDF
          </button>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.95rem' }}>
            <input
              type="checkbox"
              checked={useLetterhead}
              onChange={(e) => setUseLetterhead(e.target.checked)}
            />
            Letterhead paper
          </label>
          {total > 1 && (
            <span style={{ fontSize: '0.9rem', color: '#555' }}>{total} pages</span>
          )}
          <button onClick={onClose} className={m.closeModalBtn}>Close</button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};

export default InternationalInvoicePreview;
