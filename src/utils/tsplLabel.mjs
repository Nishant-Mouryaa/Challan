import { labelFontSize } from './addressLabel.mjs';

// Renders an address label as a 1-bit image and wraps it in TSPL commands.
// Assumes a 203 dpi head (8 dots per mm) with 72 mm printable width.
export const DOTS_WIDTH = 576;
export const DOTS_HEIGHT = 812; // 101.6 mm
export const LABEL_GAP_MM = 3; // change if your roll has a different gap

const MARGIN = 20;
const MAX_WIDTH = DOTS_WIDTH - MARGIN * 2;
const clean = (value) => String(value || '').trim();

function wrap(ctx, text) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (ctx.measureText(joined).width <= MAX_WIDTH) { line = joined; continue; }
      if (line) lines.push(line);
      line = '';
      for (const char of word) { // break words wider than the label
        if (line && ctx.measureText(line + char).width > MAX_WIDTH) { lines.push(line); line = ''; }
        line += char;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function drawLabel(ctx, label) {
  const to = [label.name, label.company, label.address,
    [label.city, label.state, label.pin].map(clean).filter(Boolean).join(', '),
    clean(label.phone) && `Phone: ${clean(label.phone)}`].map(clean).filter(Boolean);
  const from = [label.sender].map(clean).filter(Boolean);
  const tracking = clean(label.tracking) && `Tracking: ${clean(label.tracking)}`;
  const font = (size, bold) => `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`;

  // Try the largest text first and shrink until everything fits.
  const requested = Math.round(labelFontSize(label.fontSize) * 203 / 72);
  for (let size = requested; size >= 22; size -= 2) {
    const rows = [];
    let y = MARGIN;
    const add = (texts, px, bold) => {
      ctx.font = font(px, bold);
      for (const text of texts) for (const line of wrap(ctx, text)) {
        rows.push({ line, y, font: ctx.font });
        y += Math.round(px * 1.25);
      }
    };
    add(['TO'], 26, true);
    add(to, size, false);
    if (from.length) { y += 24; add(['FROM'], 22, true); add(from, size - 6, false); }
    if (tracking) { y += 24; add([tracking], 24, true); }
    if (y > DOTS_HEIGHT - MARGIN) continue;

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, DOTS_WIDTH, DOTS_HEIGHT);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'top';
    for (const row of rows) { ctx.font = row.font; ctx.fillText(row.line, MARGIN, row.y); }
    return;
  }
  throw new Error('Address is too long for this sticker. Shorten the address or sender details.');
}

// RGBA pixels -> TSPL bitmap bytes. In TSPL a 0 bit prints black.
export function packBitmap(rgba, width, height) {
  const rowBytes = Math.ceil(width / 8);
  const out = new Uint8Array(rowBytes * height).fill(0xff);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const grey = rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
      if (grey < 160) out[y * rowBytes + (x >> 3)] &= ~(0x80 >> (x % 8));
    }
  }
  return out;
}

export function buildTsplJob(bitmap, copies = 1) {
  const encoder = new TextEncoder();
  const head = encoder.encode(
    `SIZE 76.2 mm,101.6 mm\r\nGAP ${LABEL_GAP_MM} mm,0 mm\r\nDIRECTION 1\r\nCLS\r\n`
    + `BITMAP 0,0,${DOTS_WIDTH / 8},${DOTS_HEIGHT},0,`,
  );
  const tail = encoder.encode(`\r\nPRINT 1,${copies}\r\n`);
  const job = new Uint8Array(head.length + bitmap.length + tail.length);
  job.set(head, 0);
  job.set(bitmap, head.length);
  job.set(tail, head.length + bitmap.length);
  return job;
}
