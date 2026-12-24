// Article number: 2 letters, 8 digits, check digit, "IN".
export function parsePostNumber(value) {
  const code = String(value || '').replace(/\s+/g, '').toUpperCase();
  const match = /^[A-Z]{2}(\d{8})(\d)IN$/.exec(code);
  if (!match) return null;
  const sum = [8, 6, 4, 2, 3, 5, 9, 7].reduce((t, w, i) => t + w * Number(match[1][i]), 0);
  let check = 11 - (sum % 11);
  if (check === 10) check = 0;
  else if (check === 11) check = 5;
  return check === Number(match[2]) ? code : null;
}
