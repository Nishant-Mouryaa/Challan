export function parseBlueDartNumber(value) {
  const code = String(value || '').trim().replace(/^#+|#+$/g, '').replace(/\s+/g, '');
  return /^\d{8,15}$/.test(code) ? code : null;
}

// Prefer the AWB label, then the handwritten number between hash marks.
export function parseBlueDartText(text) {
  const value = String(text || '');
  const labeled = /\b(?:AWB|AW8|WAYBILL|TRACKING(?:\s*(?:NO|NUMBER))?)\s*[#:.\s-]*([0-9]{8,15})(?!\d)/i.exec(value);
  const hashed = /#\s*(\d{8,15})\s*#/g;
  const number = parseBlueDartNumber(labeled?.[1]) || parseBlueDartNumber(hashed.exec(value)?.[1]);
  const dimensions = /\b(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/.exec(value);
  // Ignore lines describing volumetric or dimensional weight.
  const weightLines = value.split(/\r?\n/).filter((line) => !/\b(?:vol(?:umetric)?|dimensional)\b/i.test(line));
  const weightPattern = /(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|grams?)\b/i;
  const weight = weightLines.filter((line) => /\bactual\b/i.test(line)).map((line) => weightPattern.exec(line)).find(Boolean)
    || weightLines.map((line) => weightPattern.exec(line)).find(Boolean);
  const pin = /\b([1-9]\d{5})\b/.exec(value)?.[1] || '';
  return {
    number,
    bookingReference: /\binvoice\s*(?:no\.?|number|#)?\s*[:#-]?\s*(\d{5,15})\b/i.exec(value)?.[1] || '',
    lengthCm: dimensions?.[1] || '', widthCm: dimensions?.[2] || '', heightCm: dimensions?.[3] || '',
    weightKg: weight ? String(Number(weight[1]) / (/^kg/i.test(weight[2]) ? 1 : 1000)) : '',
    pincode: pin,
  };
}
const states = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Delhi','Puducherry','Jammu and Kashmir','Ladakh'];

export function parseBlueDartAddress(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const shipping = lines.findIndex((l) => /^(?:shipping address|ship to|deliver to|consignee|recipient|receiver)\b/i.test(l));
  const to = lines.findIndex((l) => /^to\s*[,.:;-]?\s*$/i.test(l));
  const start = shipping >= 0 ? shipping : to;
  const { contactName, recipientPhone } = parseBlueDartContact(text);
  if (start < 0) return { contactName, recipientPhone };
  const first = lines[start].replace(/^(?:shipping address|ship to|deliver to|consignee|recipient|receiver|to)\b[ ,:.;-]*/i, '');
  const body = [...(first ? [first] : []), ...lines.slice(start + 1)];
  const addressLines = [];
  let phone = /(?:^|\s)(?:contact(?: number)?|mobile(?: no\.?)?|ph(?:one)?|tel)\s*[:#.-]*\s*([6-9]\d{9})\b/im.exec(body.join('\n'))?.[1] || '';
  for (const line of body.slice(0, 12)) {
    if (/^(?:bill to|gstin|state code|invoice|blue dart|awb|spz\/|tax invoice)\b/i.test(line)) break;
    const phoneMatch = /(?:\+91[ -]?)?\b([6-9]\d{9})\b/.exec(line);
    if (phoneMatch) phone ||= phoneMatch[1];
    if (/^(?:contact|mobile|mob\b|phone|ph\b|tel\b)/i.test(line)) break;
    if (phoneMatch || /^(?:state name|india\s*$|invoice|blue dart)/i.test(line)) continue;
    addressLines.push(line);
    if (/\b[1-9]\d{5}\b/.test(line)) {
      // State may appear on the following line.
      const next = body[body.indexOf(line) + 1] || '';
      if (states.some((state) => next.toLowerCase() === state.toLowerCase() ||
        /^state name/i.test(next) && next.toLowerCase().includes(state.toLowerCase()))) addressLines.push(next);
      break;
    }
  }
  const joined = addressLines.join(' ');
  const pin = /\b[1-9]\d{5}\b/.exec(joined)?.[0] || '';
  const state = states.find((s) => new RegExp('\\b' + s + '\\b', 'i').test(joined)) || '';
  const name = addressLines[0] || '';
  const rest = addressLines.slice(1).filter((l) => l.toLowerCase() !== state.toLowerCase() && !/^state name/i.test(l));
  let city = '';
  const pinIndex = rest.findIndex((l) => pin && l.includes(pin));
  if (pinIndex >= 0) {
    const before = rest[pinIndex].split(pin)[0].replace(/[, -]+$/, '').trim();
    if (before && /^[a-z .-]+$/i.test(before)) {
      city = before;
      rest.splice(pinIndex, 1);
    } else rest.splice(pinIndex, 1);
    if (!city && pinIndex > 0 && /^[a-z .-]+$/i.test(rest[pinIndex - 1] || '')) {
      city = rest.splice(pinIndex - 1, 1)[0];
    }
  }
  return { recipientName: name, address: rest.join(', '), city, state, pincode: pin, contactName, recipientPhone: recipientPhone || phone };
}

export function blueDartOcrLines(data) {
  return (data.blocks || []).flatMap((block) => (block.paragraphs || [])
    .flatMap((paragraph) => paragraph.lines || []))
    .filter((line) => line.bbox && line.text?.trim());
}

// Locate the delivery block using the image coordinates supplied by OCR.
// Sparse OCR can interleave the bill-to, ship-to and invoice columns.
export function blueDartReceiverArea(lines, width, height) {
  const heading = /\b(?:shipping\s+address|ship\s+to|deliver\s+to|consignee|recipient|receiver)\b/i;
  let shipping = lines.find((line) => heading.test(line.text));
  if (!shipping) {
    const first = lines.find((line) => /^\s*shipping\s*$/i.test(line.text));
    const second = first && lines.find((line) => /^\s*address\s*$/i.test(line.text)
      && Math.abs(line.bbox.y0 - first.bbox.y0) < (first.bbox.y1 - first.bbox.y0) * 1.5
      && line.bbox.x0 >= first.bbox.x0 && line.bbox.x0 - first.bbox.x1 < width * 0.06);
    if (second) shipping = { text: 'Shipping Address', bbox: {
      x0: first.bbox.x0, y0: first.bbox.y0, x1: second.bbox.x1, y1: Math.max(first.bbox.y1, second.bbox.y1),
    } };
  }
  const to = lines.find((line) => /^\s*to\s*[,.:;-]?\s*$/i.test(line.text));
  const anchor = shipping || to;
  if (!anchor) return null;
  const { x0, y0, x1, y1 } = anchor.bbox;
  const isShipping = Boolean(shipping);
  const left = Math.max(0, Math.floor(x0 - width * 0.015));
  const top = Math.max(0, Math.floor(y0 - height * 0.015));
  // Shipping labels on invoice envelopes occupy the right-hand column.
  // A standalone To label usually heads a larger, single address block.
  let right = isShipping ? Math.min(width, Math.max(x1 + width * 0.08, x0 + width * 0.29))
    : Math.min(width, left + width * 0.62);
  const neighbor = lines.filter((line) => /\b(?:invoice|bill\s+to|blue\s+dart|awb)\b/i.test(line.text)
    && line.bbox.x0 > x1 && Math.abs(line.bbox.y0 - y0) < height * 0.35)
    .sort((a, b) => a.bbox.x0 - b.bbox.x0)[0];
  if (neighbor) right = Math.min(right, neighbor.bbox.x0 - width * 0.01);
  const bottom = Math.min(height, y1 + height * (isShipping ? 0.40 : 0.43));
  if (right - left < width * 0.12 || bottom <= top) return null;
  return { x: left, y: top, width: Math.round(right - left), height: Math.round(bottom - top) };
}


export function parseBlueDartContact(text) {
  const value = String(text || '');
  const name = /\b(?:Mrs|Mr|Ms|Prof(?:essor)?|Dr)\.?\s*\/?\s*(?:(?:Mrs|Mr|Ms|Dr)\.?\s*)?([A-Za-z][A-Za-z .'-]{1,55}?)(?=\s*(?:\/|\bPh(?:one)?\b|\bMob(?:ile)?\b|\n|$))/i.exec(value)?.[1]?.trim() || '';
  const labeledPhone = /\b(?:ph(?:one)?|mob(?:ile)?|contact(?: number)?)\s*[#:. -]*\s*(?:\+91[ -]?)?([6-9]\d{9})\b(?:\s*\/\s*([6-9]\d{9})\b)?/i.exec(value);
  return { contactName: name, recipientPhone: labeledPhone ? [labeledPhone[1], labeledPhone[2]].filter(Boolean).join(' / ') : '' };
}

// Locate a destination PIN when the label has no shipping heading.
export function blueDartUnheadedArea(lines, width, height) {
  const sender = lines.filter((l) => /\b(?:br[uù]ker|sender|from)\b/i.test(l.text));
  const pins = lines.filter((l) => /\b[1-9]\d{5}\b/.test(l.text)
    && !/invoice|awb|gstin|phone|mobile|contact|blue dart/i.test(l.text));
  const org = /\b(?:limited|ltd|pvt|corporation|university|centre|center|institute|hospital|college|laboratory|labs)\b/i;
  const candidates = pins.filter((l) => {
    const cx = (l.bbox.x0 + l.bbox.x1) / 2;
    const cy = (l.bbox.y0 + l.bbox.y1) / 2;
    return !sender.some((s) => {
      const sx = (s.bbox.x0 + s.bbox.x1) / 2;
      const sy = (s.bbox.y0 + s.bbox.y1) / 2;
      return Math.abs(sx - cx) < width * 0.22 && Math.abs(sy - cy) < height * 0.42;
    }) && cx > width * 0.23;
  }).map((l) => {
    const cx = (l.bbox.x0 + l.bbox.x1) / 2;
    const nearby = lines.some((n) => org.test(n.text) && n.bbox.y1 < l.bbox.y0
      && l.bbox.y0 - n.bbox.y1 < height * 0.28
      && Math.abs((n.bbox.x0 + n.bbox.x1) / 2 - cx) < width * 0.20);
    return { l, cx, score: (nearby ? 2 : 0) + (cx > width * 0.35 ? 1 : 0) };
  }).sort((a, b) => b.score - a.score);
  if (!candidates.length || candidates[0].score < 2) return null;
  const { l, cx } = candidates[0];
  const x = Math.max(0, Math.floor(cx - width * 0.24));
  const y = Math.max(0, Math.floor(l.bbox.y0 - height * 0.25));
  const right = Math.min(width, Math.ceil(cx + width * 0.24));
  const bottom = Math.min(height, Math.ceil(l.bbox.y1 + height * 0.045));
  return { x, y, width: right - x, height: bottom - y };
}

export function parseBlueDartUnheadedAddress(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const org = /\b(?:limited|ltd|pvt|corporation|university|centre|center|institute|hospital|college|laboratory|labs)\b/i;
  const pinIndex = lines.findIndex((l) => /\b[1-9]\d{5}\b/.test(l) && !/invoice|awb|gstin|phone|contact/i.test(l));
  if (pinIndex < 0) return {};
  const start = lines.findIndex((l, i) => i < pinIndex && org.test(l) && !/br[uù]ker|invoice|blue dart/i.test(l));
  if (start < 0) return {};
  const pinLine = lines[pinIndex];
  const pin = /\b[1-9]\d{5}\b/.exec(pinLine)[0];
  const state = states.find((s) => lines.slice(pinIndex, pinIndex + 2).join(' ').toLowerCase().includes(s.toLowerCase())) || '';
  const before = pinLine.split(pin)[0].replace(/[, -]+$/, '').trim();
  const city = before || (pinIndex > start + 1 ? lines[pinIndex - 1].replace(/[, -]+$/, '') : '');
  const address = lines.slice(start + 1, pinIndex - (before ? 0 : city ? 1 : 0))
    .filter((l) => !/^(?:desk|contact|ph\b|invoice|blue dart|bpec)/i.test(l)).join(', ');
  return { recipientName: lines[start], address, city, state, pincode: pin };
}
