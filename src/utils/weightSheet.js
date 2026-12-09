// Helpers for the Shipment Weight & Dimensions sheet.
//
//   Vol. weight        = (L x W x H) / 4750          (cm -> kg)
//   Chargeable weight  = the highest of: the minimum per box (default 10 kg),
//                        the box's actual weight, and its volumetric weight, rounded up
//                        to the next whole kg. A value typed into the Chargeable cell can
//                        increase the calculated weight.

export const VOLUMETRIC_DIVISOR = 4750;
export const DEFAULT_MIN_CHARGEABLE = 10;
export const DEFAULT_RATE_PER_KG = 35;
export const MAX_BOXES = 100;

export const emptyRow = () => ({ actual: '', l: '', w: '', h: '', chargeable: '' });

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

// Parses a typed value. Blank, negative or non-numeric input becomes null.
export function toNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

// Accepts only what a weight/size field should hold: digits and one decimal point.
export const isNumericInput = (value) => /^\d*\.?\d*$/.test(value);

// "24." -> "24", "03.50" -> "3.5", "" -> ""
export function formatPlain(value) {
  const parsed = toNumber(value);
  return parsed === null ? '' : String(parsed);
}

export function volumetricWeight(l, w, h, divisor = VOLUMETRIC_DIVISOR) {
  const length = toNumber(l);
  const width = toNumber(w);
  const height = toNumber(h);
  if (length === null || width === null || height === null) return null;
  const div = toNumber(divisor) || VOLUMETRIC_DIVISOR;
  return round2((length * width * height) / div);
}

export function computeRow(row, minChargeable) {
  const actual = toNumber(row.actual);
  const vol = volumetricWeight(row.l, row.w, row.h);
  const minimum = toNumber(minChargeable) ?? 0;
  const override = toNumber(row.chargeable);

  // Leave an untouched row blank instead of showing the minimum on it.
  const automatic =
    actual === null && vol === null
      ? null
      : Math.ceil(Math.max(minimum, actual ?? 0, vol ?? 0));
  const chargeable =
    override === null
      ? automatic
      : Math.ceil(Math.max(override, automatic ?? 0));

  return {
    actual,
    vol,
    automatic,
    chargeable,
    overridden: override !== null,
  };
}

// `computedRows` is the array returned by mapping computeRow over the rows.
export function sheetTotals(computedRows) {
  let actual = 0;
  let chargeable = 0;
  let hasData = false;

  computedRows.forEach((row) => {
    if (row.actual !== null) {
      actual += row.actual;
      hasData = true;
    }
    if (row.chargeable !== null) {
      chargeable += row.chargeable;
      hasData = true;
    }
  });

  return { actual: round2(actual), chargeable: round2(chargeable), hasData };
}

export function clampBoxCount(input) {
  const parsed = parseInt(input, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, MAX_BOXES);
}

// "2026-11-27" -> "27-11-26", the format printed on the existing paper sheet.
export function formatSheetDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return match ? `${match[3]}-${match[2]}-${match[1].slice(2)}` : '';
}

// Local date as YYYY-MM-DD (not UTC, so it matches the user's calendar day).
export function todayIso(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// ---- Fitting the sheet on one A4 page ----------------------------------------------------
// The print stylesheet leaves 8 mm margins, so 281 mm of height is usable. Measured in the
// browser, the title, location/date line and column headings take about 37 mm; 43 mm is used
// here so a long address that wraps onto a second line still fits. Every row is drawn about
// 0.3 mm taller than its height because of its border, and the Total and Cost rows count too.
const USABLE_HEIGHT_MM = 281;
const FIXED_HEIGHT_MM = 43;
const ROW_BORDER_MM = 0.3;
const MIN_ROW_MM = 4.5;

// Row height (mm) and text size (pt) so `count` boxes plus the Total and Cost rows fit one page.
// Rows keep their roomy default height for small sheets and only shrink when there are many boxes.
export function fitRowMetrics(count, mode) {
  const roomyRowMm = mode === 'pen' ? 11 : 9;
  const perRowMm = (USABLE_HEIGHT_MM - FIXED_HEIGHT_MM) / (Math.max(count, 0) + 2);
  const fitMm = Math.floor((perRowMm - ROW_BORDER_MM) * 10) / 10;
  const rowMm = Math.max(MIN_ROW_MM, Math.min(roomyRowMm, fitMm));
  const fontPt = Math.max(6.5, Math.min(11, Math.round(rowMm * 1.3 * 10) / 10));
  return { rowMm, fontPt };
}

// Largest number of boxes that still fits on a single page at the smallest row height.
export const MAX_BOXES_ONE_PAGE =
  Math.floor((USABLE_HEIGHT_MM - FIXED_HEIGHT_MM) / (MIN_ROW_MM + ROW_BORDER_MM)) - 2;

// WS-YYYYMMDD-XXXX, in the same style as the challan numbers (DC-YYYYMMDD-XXXX).
export function generateSheetNo(now = new Date()) {
  const compactDate = todayIso(now).replace(/-/g, '');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `WS-${compactDate}-${random}`;
}
