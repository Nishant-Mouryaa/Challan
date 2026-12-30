const isoDay = (year, month, day) => {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10);
};

export function billingPeriod(month, day) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(month));
  const year = Number(match?.[1]);
  const index = Number(match?.[2]) - 1;
  const cycleDay = Number(day);
  if (!match || year < 1900 || year > 9998 || index < 0 || index > 11 ||
      !Number.isInteger(cycleDay) || cycleDay < 1 || cycleDay > 31) {
    throw new Error('Choose a valid start month and billing day.');
  }
  const next = new Date(Date.UTC(year, index + 1, 1));
  return {
    start: isoDay(year, index, cycleDay),
    end: isoDay(next.getUTCFullYear(), next.getUTCMonth(), cycleDay),
  };
}

export function inBillingPeriod(date, period) {
  return typeof date === 'string' && date >= period.start && date < period.end;
}
