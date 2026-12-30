export const WEIGHT_MIS_DEFAULTS = { divisor: 4750, minimum: 10, rate: 40 };

const number = (v) => v === '' || v == null || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v);

export function calculateWeightMis(row, settings) {
  const actual = number(row.actual);
  const dimensions = [row.l, row.w, row.h].map(number);
  const divisor = number(settings.divisor);
  const minimum = number(settings.minimum);
  const rate = number(settings.rate);
  const rawVolume = dimensions.every((n) => n !== null) && divisor > 0
    ? dimensions.reduce((a, b) => a * b, 1) / divisor : null;
  const volume = settings.roundChargeable && rawVolume !== null
    ? Math.round((rawVolume + Number.EPSILON) * 100) / 100 : rawVolume;
  const rawBase = actual === null ? null : Math.max(actual, volume ?? 0, minimum ?? 0);
  const base = rawBase === null ? null : settings.roundChargeable ? Math.ceil(rawBase) : rawBase;
  const override = number(row.chargeable);
  const chargeable = override ?? base;
  return { actual, volume, base, chargeable, rate, cost: chargeable === null || rate === null ? null : chargeable * rate };
}

// PDF text items are grouped by their vertical position. Coordinates are in
// viewport units, with y increasing down the page, for both PDF text and OCR.
export function groupWeightPdfLines(items, pageWidth) {
  const tolerance = Math.max(2, pageWidth * 0.006);
  const lines = [];
  for (const item of [...items].filter((i) => i.text?.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    let line = lines.find((l) => Math.abs(l.y - item.y) <= tolerance);
    if (!line) { line = { y: item.y, items: [] }; lines.push(line); }
    line.items.push(item);
  }
  return lines.sort((a, b) => a.y - b.y).map((line) => {
    const sorted = line.items.sort((a, b) => a.x - b.x);
    const groups = [];
    for (const item of sorted) {
      const last = groups.at(-1);
      if (last && item.x - last.right < pageWidth * 0.025) {
        last.text += ' ' + item.text.trim();
        last.right = Math.max(last.right, item.x + item.width);
      } else groups.push({ text: item.text.trim(), x: item.x, right: item.x + item.width });
    }
    return { ...line, groups, text: groups.map((g) => g.text).join(' ') };
  });
}

function dateIso(value) {
  const m = /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(value || '');
  if (!m) return '';
  const year = m[3].length === 2 ? '20' + m[3] : m[3];
  const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const date = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : '';
}

export function parseWeightPdfPage(items, pageWidth) {
  const lines = groupWeightPdfLines(items, pageWidth);
  const all = lines.map((l) => l.text).join('\n');
  const location = /\blocation\s*[-:]?\s*(.*?)(?=\s+(?:no\.?\s*of\s*boxes|boxes|date)\s*[-:]|$)/im.exec(all)?.[1]?.trim() || '';
  const date = dateIso(/\bdate\s*[-:]?\s*([\d./-]+)/i.exec(all)?.[1]);
  const count = /\b(?:no\.?\s*of\s*boxes|boxes)\s*[-:]?\s*(\d+)/i.exec(all)?.[1];
  const tracking = /\btrack(?:ing|ign)\s*(?:no\.?|number)?\s*[-:#]?\s*([A-Z0-9-]+)/i.exec(all)?.[1] || '';
  // Headers can wrap over several lines in rendered or scanned sheets.
  const headerIndex = lines.findIndex((l) => /\bactual\b/i.test(l.text) && !/\btotal\b/i.test(l.text));
  const rows = [];
  if (headerIndex >= 0) {
    const headerY = lines[headerIndex].y;
    const headerLines = lines.filter((l) => Math.abs(l.y - headerY) <= pageWidth * 0.055 &&
      /[a-z]/i.test(l.text) && !/\btotal\b/i.test(l.text));
    const groups = headerLines.flatMap((l) => l.groups);
    const patterns = [/^sr\b|^s\.?\s*no/i, /^actual\b/i, /^L(?:\s*\(?cm|$)/i, /^W(?:\s*\(?cm|$)/i, /^H(?:\s*\(?cm|$)/i];
    const centers = patterns.map((p) => {
      const g = groups.find((v) => p.test(v.text));
      return g ? (g.x + g.right) / 2 : null;
    });
    if (centers.every((c) => c !== null)) {
      const headerEnd = Math.max(...headerLines.map((l) => l.y));
      for (const line of lines.filter((l) => l.y > headerEnd)) {
        if (/\btotal\b/i.test(line.text)) break;
        const cells = Array(5).fill('');
        for (const g of line.groups) {
          if (!/^\d+(?:\.\d+)?$/.test(g.text)) continue;
          const center = (g.x + g.right) / 2;
          const index = centers.reduce((best, c, i) => Math.abs(c - center) < Math.abs(centers[best] - center) ? i : best, 0);
          cells[index] = g.text;
        }
        if (/^\d+$/.test(cells[0]) && cells[1]) {
          rows.push({ serial: Number(cells[0]), actual: cells[1], l: cells[2], w: cells[3], h: cells[4], chargeable: '', notes: '' });
        }
      }
    }
  }
  // Older downloads are images of the preview. OCR may lose one of the
  // wrapped column headings. Recover rows using the preview's fixed table
  // layout when the normal heading-based parser cannot identify the columns.
  if (!rows.length && /shipment\s+weight\s*&?\s*dimensions/i.test(all) && headerIndex >= 0) {
    const headerY = lines[headerIndex].y;
    const headerText = lines.filter((l) => Math.abs(l.y - headerY) < pageWidth * 0.06)
      .map((l) => l.text).join(' ');
    const columnCount = 5 + (/\bvol(?:\.|umetric|\b)/i.test(headerText) ? 1 : 0) +
      (/\bchargeable\b/i.test(headerText) ? 1 : 0);
    const left = pageWidth * 8 / 210;
    const tableWidth = pageWidth * 194 / 210;
    const step = tableWidth * 0.89 / (columnCount - 1);
    const centers = [left + tableWidth * 0.055,
      ...Array.from({ length: 4 }, (_, i) => left + tableWidth * 0.11 + step * (i + 0.5))];
    for (const line of lines.filter((l) => l.y > headerY)) {
      if (/\btotal\b/i.test(line.text)) break;
      const cells = Array(5).fill('');
      for (const g of line.groups) {
        if (!/^\d+(?:\.\d+)?$/.test(g.text)) continue;
        const x = (g.x + g.right) / 2;
        const distances = centers.map((c) => Math.abs(c - x));
        const index = distances.indexOf(Math.min(...distances));
        if (distances[index] < step * 0.48) cells[index] = g.text;
      }
      if (/^\d+$/.test(cells[0]) && Number(cells[0]) > 0 && Number(cells[0]) <= 100 && cells[1]) {
        rows.push({ serial: Number(cells[0]), actual: cells[1], l: cells[2], w: cells[3], h: cells[4], chargeable: '', notes: '' });
      }
    }
  }
  return { location, date, tracking, client: /\(([^)]+)\)/.exec(location)?.[1] || '',
    expectedBoxes: count ? Number(count) : null, ...WEIGHT_MIS_DEFAULTS, rows,
    warnings: !rows.length ? ['No box table could be read.'] : [] };
}

export function weightMisTotals(sheet) {
  return sheet.rows.map((r) => calculateWeightMis(r, sheet)).reduce((t, r) => ({
    actual: t.actual + (r.actual ?? 0), volume: t.volume + (r.volume ?? 0),
    chargeable: t.chargeable + (r.chargeable ?? 0), cost: t.cost + (r.cost ?? 0),
  }), { actual: 0, volume: 0, chargeable: 0, cost: 0 });
}

export function validateWeightMisReport(input, { draft = false, allowMissingMetadata = false } = {}) {
  const cleanText = (v, max) => String(v ?? '').trim().slice(0, max);
  const validNumber = (v, positive = false) => v !== '' && v != null &&
    Number.isFinite(Number(v)) && Number(v) >= (positive ? 0.000001 : 0) && Number(v) <= 1000000;
  if (!input || !Array.isArray(input.sheets) || !input.sheets.length || input.sheets.length > 100) {
    throw new Error('Provide between 1 and 100 shipment sheets.');
  }
  let total = 0;
  const sheets = input.sheets.map((s, sheetIndex) => {
    const optional = draft || allowMissingMetadata;
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(s?.date || '') &&
      Number.isFinite(Date.parse(s.date + 'T00:00:00Z')) &&
      new Date(s.date + 'T00:00:00Z').toISOString().slice(0, 10) === s.date;
    if (!s || (!optional && !cleanText(s.location, 200)) || ((!optional || s.date) && !validDate)) {
      throw new Error('Sheet ' + (sheetIndex + 1) + ' needs a location and valid date.');
    }
    if (!validNumber(s.divisor, true) || !validNumber(s.minimum) || !validNumber(s.rate)) {
      throw new Error('Check the divisor, minimum and rate.');
    }
    if (!Array.isArray(s.rows) || !s.rows.length || s.rows.length > 1000 || (total += s.rows.length) > 5000) {
      throw new Error('Check the number of box rows.');
    }
    const rows = s.rows.map((r, i) => {
      if (!r || (!validNumber(r.actual, true) && !(draft && (r.actual === '' || r.actual == null))))
        throw new Error('Enter a positive actual weight for sheet ' + (sheetIndex + 1) + ', box ' + (i + 1) + '.');
      for (const key of ['l', 'w', 'h', 'chargeable']) {
        if (r[key] !== '' && r[key] != null && !validNumber(r[key], true)) throw new Error('Check ' + key + ' for box ' + (i + 1) + '.');
      }
      return { serial: i + 1, actual: r.actual === '' || r.actual == null ? '' : Number(r.actual), l: r.l === '' || r.l == null ? '' : Number(r.l),
        w: r.w === '' || r.w == null ? '' : Number(r.w), h: r.h === '' || r.h == null ? '' : Number(r.h),
        chargeable: r.chargeable === '' || r.chargeable == null ? '' : Number(r.chargeable), notes: cleanText(r.notes, 300) };
    });
    return { location: cleanText(s.location, 200), date: s.date || '', client: cleanText(s.client, 120),
      tracking: cleanText(s.tracking, 80), divisor: Number(s.divisor), minimum: Number(s.minimum),
      rate: Number(s.rate), rows, source: cleanText(s.source, 200), page: Number(s.page) || 1,
      ...(s.roundChargeable === true ? { roundChargeable: true } : {}) };
  });
  return { title: cleanText(input.title, 160) || 'Weight MIS report', sheets };
}
