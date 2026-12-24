// Turns OCR lines ([{ words: [{ text, bbox }] }]) from a Speed Post receipt into row fields.
const join = (words) => words.map((w) => w.text.replace(/(?<=[A-Z])[|\]](?![a-z])/g, 'I')).join(' ').trim();

export function parsePostReceipt(lines) {
  const all = lines.map((l) => join(l.words));
  const text = all.join('\n');
  const out = {};
  const date = [...text.matchAll(/(\d{2})[-.](\d{2})[-.](20\d{2})/g)]
    .find((m) => +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12);
  if (date) out.bookingDate = `${date[3]}-${date[2]}-${date[1]}`;
  const weight = /Charged[^\n]*?g\w*\s*[)}\]]\s*[:;.]\s*(\d+)(?![\dA-Z])/i.exec(text)
    || /Phy[^\n]*?[)}\]]\s*[:;.]\s*(\d+)(?![\dA-Z])/i.exec(text);
  if (weight) out.weightG = weight[1];
  const tariff = /Ba\w*\s*T\w+\s*[:;.]\s*(\d+\.\d{2})/i.exec(text);
  if (tariff) out.tariff = tariff[1];
  const delivery = /(?:Dely|P\w*code)[^\n]*\((\d{6})\)/i.exec(text)?.[1];

  // Sender and Receiver are two columns. The right-hand "Mobile" marks where the second starts.
  const end = all.findIndex((l) => /Track|complaint/i.test(l));
  const start = all.reduce((last, l, i) => (/Mode\s*of|Tar\w*\s*[:;]|Rece\w*r/i.test(l) ? i : last), -1);
  const body = lines.slice(start + 1, end > start ? end : undefined);
  const mobiles = body.flatMap((l) => l.words.filter((w) => /^Mob/i.test(w.text)));
  const rightWord = mobiles.sort((a, b) => b.bbox.x0 - a.bbox.x0)[0];
  if (start >= 0 && rightWord && mobiles.length > 1) {
    const split = rightWord.bbox.x0 - (rightWord.bbox.y1 - rightWord.bbox.y0);
    const column = (right) => body
      .map((l) => join(l.words.filter((w) => (w.bbox.x0 >= split) === right && /[A-Za-z0-9]{1}/.test(w.text))))
      .filter((t) => t.length > 1);
    const parse = (rows) => {
      const mobile = rows.findIndex((t) => /Mob/i.test(t));
      const statePin = rows.findIndex((t) => /[A-Za-z]\s*[-–—]\s*\d{6}/.test(t));
      const match = statePin >= 0 ? /^(.*?)\s*[-–—]\s*(\d{6})/.exec(rows[statePin]) : null;
      return {
        name: mobile > 0 ? rows.slice(0, mobile).join(' ') : rows[0] || '',
        address: mobile >= 0 && statePin > mobile ? rows.slice(mobile + 1, statePin - 1).join(', ') : '',
        city: statePin > 0 ? rows[statePin - 1] : '',
        state: match?.[1] || '',
        pin: match?.[2] || '',
      };
    };
    const to = parse(column(true));
    const from = parse(column(false));
    Object.assign(out, {
      recipientName: to.name, address: to.address, city: to.city, state: to.state,
      pincode: to.pin, senderName: from.name, senderCompany: from.address.split(',')[0],
    });
  }
  out.pincode ||= delivery || '';
  out.pinMismatch = Boolean(delivery && out.pincode && delivery !== out.pincode);
  return out;
}

export const ocrLines = (data) =>
  (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

// Suggest a client only when exactly one matches both the sender and the company.
export function suggestClient({ senderName, senderCompany }, clients, aliases) {
  const tokens = (v) => String(v || '').toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w.length > 3);
  // Allow one misread letter, e.g. FEOBANK for FEDBANK.
  const near = (a, b) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length <= 1;
  const person = tokens(senderName);
  const company = tokens(senderCompany)[0];
  if (!person.length || !company) return '';
  const names = [
    ...clients.map((c) => [c.id, c.name]),
    ...aliases.map((a) => [a.clientId, a.sourceName]),
  ];
  const ids = new Set(names.filter(([, n]) => {
    const words = tokens(n);
    return words.some((w) => near(w, company)) && person.some((p) => words.some((w) => near(w, p)));
  }).map(([id]) => id));
  return ids.size === 1 ? [...ids][0] : '';
}
