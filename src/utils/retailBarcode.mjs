// Retail GTINs are strings so leading zeroes are preserved.
export function normalizeBarcode(value) {
  const digits = String(value ?? '').replace(/\s/g, '');
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return '';
  let sum = 0;
  for (let i = digits.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) {
    sum += Number(digits[i]) * weight;
  }
  if ((10 - sum % 10) % 10 !== Number(digits.at(-1))) return '';
  // Treat zero-padded representations of the same GTIN as identical.
  return digits.padStart(14, '0');
}

export function displayBarcode(value) {
  const digits = String(value || '');
  if (digits.length !== 14) return digits;
  if (digits.startsWith('000000')) return digits.slice(6);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return digits.slice(1);
  return digits;
}

const patterns = [
  [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
  [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];
const parity = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function digitFor(runs, unit, allowG) {
  let best = null;
  for (let digit = 0; digit < 10; digit++) {
    for (const kind of allowG ? ['L', 'G'] : ['L']) {
      const pattern = kind === 'G' ? [...patterns[digit]].reverse() : patterns[digit];
      const error = pattern.reduce((sum, width, i) => sum + Math.abs(runs[i] / unit - width), 0);
      if (!best || error < best.error) best = { digit, kind, error };
    }
  }
  return best && best.error < 2.1 ? best : null;
}

function decodeRuns(runs, start, count) {
  const total = count === 13 ? 59 : 43;
  const modules = count === 13 ? 95 : 67;
  const segment = runs.slice(start, start + total);
  if (segment.length !== total) return '';
  const unit = segment.reduce((a, b) => a + b, 0) / modules;
  if (unit < 1) return '';
  const half = count === 13 ? 6 : 4;
  const center = 3 + half * 4;
  const guards = [0, 1, 2, ...Array.from({ length: 5 }, (_, i) => center + i), total - 3, total - 2, total - 1];
  if (guards.some((i) => Math.abs(segment[i] / unit - 1) > 0.75)) return '';
  let left = '', kinds = '', right = '';
  for (let i = 0; i < half; i++) {
    const digit = digitFor(segment.slice(3 + i * 4, 7 + i * 4), unit, count === 13);
    const other = digitFor(segment.slice(center + 5 + i * 4, center + 9 + i * 4), unit, false);
    if (!digit || !other) return '';
    left += digit.digit;
    kinds += digit.kind;
    right += other.digit;
  }
  const first = count === 13 ? parity.indexOf(kinds) : '';
  if (first === -1) return '';
  const result = String(first) + left + right;
  return normalizeBarcode(result) ? result : '';
}

// Fallback for browsers without BarcodeDetector. Read a clear, horizontal EAN/UPC
// from several scan lines. The checksum rejects most incomplete readings.
export function decodeRetailFrame(image) {
  const { width, height, data } = image;
  for (const fraction of [0.5, 0.4, 0.6, 0.3, 0.7]) {
    const y = Math.floor(height * fraction);
    const values = [];
    let low = 255, high = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const value = (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10;
      values.push(value);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    if (high - low < 45) continue;
    const threshold = (low + high) / 2;
    for (const line of [values, [...values].reverse()]) {
      const runs = [];
      let black = line[0] < threshold, length = 0;
      for (const value of line) {
        const next = value < threshold;
        if (next !== black) {
          runs.push({ black, length });
          black = next;
          length = 0;
        }
        length++;
      }
      runs.push({ black, length });
      const widths = runs.map((run) => run.length);
      for (let i = 0; i < runs.length; i++) {
        if (!runs[i].black) continue;
        for (const count of [13, 8]) {
          const result = decodeRuns(widths, i, count);
          if (result) return result;
        }
      }
    }
  }
  return '';
}
