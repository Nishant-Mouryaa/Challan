/**
 * Next invoice number, worked out from the numbers already used.
 *
 * It follows the style of your latest invoice: the last run of digits is
 * counted up and the rest (prefix, "/", financial year...) is kept as is.
 *   61056923/25-26 -> 61056924/25-26
 *   EXP-0007/25-26 -> EXP-0008/25-26
 * When the latest number carries a financial year (25-26 or 2025-26) that is
 * not the current one, the year is updated and the count restarts at 1.
 * With no invoices yet it starts at "1/26-27".
 */

const FY_TOKEN = /(\d{4}|\d{2})-(\d{4}|\d{2})/;

/** Indian financial year (1 April to 31 March) containing `date`. */
export const financialYearStart = (date = new Date()) => {
  const month = date.getMonth(); // 0 = January
  return month >= 3 ? date.getFullYear() : date.getFullYear() - 1;
};

const fyLabel = (startYear, longForm = false) => {
  const end = startYear + 1;
  return longForm
    ? `${startYear}-${String(end).slice(-2)}`
    : `${String(startYear).slice(-2)}-${String(end).slice(-2)}`;
};

const normalize = (value) => String(value || '').trim().toLowerCase();

/** Pure function so it can be tested without a database. */
export const computeNextInvoiceNumber = (
  existingNumbersNewestFirst = [],
  now = new Date()
) => {
  const used = new Set(existingNumbersNewestFirst.map(normalize));
  const currentFy = financialYearStart(now);
  const latest = existingNumbersNewestFirst.find((n) => /\d/.test(String(n || '')));

  const unique = (build) => {
    let candidate = build(0);
    for (let step = 1; used.has(normalize(candidate)) && step < 10000; step += 1) {
      candidate = build(step);
    }
    return candidate;
  };

  if (!latest) return unique((step) => `${1 + step}/${fyLabel(currentFy)}`);

  const text = String(latest).trim();
  const fy = FY_TOKEN.exec(text);
  const marker = '\u0000';
  const masked = fy ? text.replace(fy[0], marker) : text;

  const digits = /(\d+)(?!.*\d)/.exec(masked);
  if (!digits) return unique((step) => `${1 + step}/${fyLabel(currentFy)}`);

  const run = digits[1];
  const padded = run.length > 1 && run.startsWith('0');
  const before = masked.slice(0, digits.index);
  const after = masked.slice(digits.index + run.length);

  let fyText = fy ? fy[0] : '';
  let restart = false;
  if (fy) {
    const longForm = fy[1].length === 4;
    const latestStart = longForm ? Number(fy[1]) : 2000 + Number(fy[1]);
    if (latestStart !== currentFy) {
      fyText = fyLabel(currentFy, longForm);
      restart = true;
    }
  }

  const base = restart ? 1 : Number(run) + 1;
  return unique((step) => {
    const seq = String(base + step);
    const shown = padded ? seq.padStart(run.length, '0') : seq;
    return `${before}${shown}${after}`.replace(marker, fyText);
  });
};
