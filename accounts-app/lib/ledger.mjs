const CREDIT = ['payment', 'credit_note', 'tds'];
export const LABEL = { invoice: 'Invoice', payment: 'Receipt', tds: 'TDS deducted', credit_note: 'Credit note', debit_note: 'Debit note', opening_balance: 'Opening balance' };
const paise = (n) => Math.round(Number(n) * 100);

// All amounts returned in rupees; arithmetic is in paise.
export function statement(rows, from, to) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || CREDIT.includes(a.type) - CREDIT.includes(b.type));
  let bal = 0, opening = 0;
  const lines = [];
  for (const r of sorted) {
    if (to && r.date > to) break;
    const credit = CREDIT.includes(r.type);
    bal += credit ? -paise(r.amount) : paise(r.amount);
    if (from && r.date < from) opening = bal;
    else lines.push({ ...r, debit: credit ? 0 : Number(r.amount), credit: credit ? Number(r.amount) : 0, balance: bal / 100 });
  }
  return { opening: opening / 100, lines, closing: bal / 100 };
}

// Credits settle the oldest debits first; what is left is aged by document date.
export function ageing(rows, asOf) {
  const past = rows.filter((r) => r.date <= asOf).sort((a, b) => a.date.localeCompare(b.date));
  let pool = past.filter((r) => CREDIT.includes(r.type)).reduce((s, r) => s + paise(r.amount), 0);
  const out = [0, 0, 0, 0];
  for (const r of past.filter((r) => !CREDIT.includes(r.type))) {
    const used = Math.min(pool, paise(r.amount));
    pool -= used;
    const days = (Date.parse(asOf) - Date.parse(r.date)) / 864e5;
    out[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] += paise(r.amount) - used;
  }
  const due = out.reduce((a, b) => a + b, 0) - pool; // negative = advance
  return { buckets: out.map((v) => v / 100), due: due / 100 };
}
