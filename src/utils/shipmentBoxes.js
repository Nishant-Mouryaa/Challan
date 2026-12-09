// One box list drives every package/weight figure on an international invoice.
//
//   invoice.boxes = [{ no: '1', l, w, h, gross, net }, ...]
//   item.boxNo    = '1'   (which box the line item is packed in)
//
// From the boxes we derive the totals the documents already read:
//   totalPackages, netWeight, grossWeight, dimensionalWeight
// so the invoice, packing list, certificate and SLI can never disagree.

import { toNumber, volumetricWeight, MAX_BOXES } from './weightSheet';

// DHL/FedEx international express normally divide by 5000. The domestic weight sheet uses
// 4750, so it stays selectable.
export const DEFAULT_VOL_DIVISOR = 5000;
export const VOL_DIVISOR_OPTIONS = [5000, 4750, 6000];
export { MAX_BOXES };

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const plain = (value) => (value === null ? '' : String(round2(value)));

export const emptyBox = (no) => ({
  no: String(no),
  l: '',
  w: '',
  h: '',
  gross: '',
  net: '',
});

export const hasBoxes = (invoice) =>
  Array.isArray(invoice?.boxes) && invoice.boxes.length > 0;

/** Volumetric weight of one box in kg, or null while a dimension is missing. */
export const boxVolWeight = (box, divisor = DEFAULT_VOL_DIVISOR) =>
  volumetricWeight(box.l, box.w, box.h, divisor);

/** Chargeable weight of one box: the higher of actual and volumetric, rounded up. */
export function boxChargeable(box, divisor = DEFAULT_VOL_DIVISOR) {
  const gross = toNumber(box.gross);
  const vol = boxVolWeight(box, divisor);
  if (gross === null && vol === null) return null;
  return Math.ceil(Math.max(gross ?? 0, vol ?? 0));
}

const dimsText = (box, divisor) => {
  const vol = boxVolWeight(box, divisor);
  if (vol === null) return '';
  return `${plain(toNumber(box.l))} × ${plain(toNumber(box.w))} × ${plain(
    toNumber(box.h)
  )} = ${Math.ceil(vol)} KGS`;
};

/**
 * Totals for the legacy root fields. Returns null when there are no boxes, meaning
 * "leave the manually typed fields alone".
 */
export function deriveShipmentTotals(boxes, divisor = DEFAULT_VOL_DIVISOR) {
  const list = Array.isArray(boxes) ? boxes : [];
  if (list.length === 0) return null;

  let net = 0;
  let gross = 0;
  let chargeable = 0;
  let hasNet = false;
  let hasGross = false;
  let hasChargeable = false;

  list.forEach((box) => {
    const n = toNumber(box.net);
    const g = toNumber(box.gross);
    const c = boxChargeable(box, divisor);
    if (n !== null) {
      net += n;
      hasNet = true;
    }
    if (g !== null) {
      gross += g;
      hasGross = true;
    }
    if (c !== null) {
      chargeable += c;
      hasChargeable = true;
    }
  });

  const labelled = list.length > 1;
  const dimensionalWeight = list
    .map((box) => {
      const text = dimsText(box, divisor);
      return text && labelled ? `BOX ${box.no}: ${text}` : text;
    })
    .filter(Boolean)
    .join(', ');

  return {
    totalPackages: String(list.length),
    netWeight: hasNet ? plain(net) : '',
    grossWeight: hasGross ? plain(gross) : '',
    dimensionalWeight,
    chargeableWeight: hasChargeable ? chargeable : null,
  };
}

/** The four root fields derived from the boxes (without the chargeable total). */
export function boxTotalFields(boxes, divisor) {
  const totals = deriveShipmentTotals(boxes, divisor);
  if (!totals) return null;
  const { chargeableWeight, ...fields } = totals; // eslint-disable-line no-unused-vars
  return fields;
}

/** Lines printed under a box on the invoice. */
export function boxNoteLines(box, divisor = DEFAULT_VOL_DIVISOR) {
  if (!box) return [];
  const lines = [];
  const gross = toNumber(box.gross);
  if (gross !== null) lines.push(`Actual Weight : ${plain(gross)} KGS`);
  const dims = dimsText(box, divisor);
  if (dims) lines.push(`Vol Weight : ${dims}`);
  return lines;
}

/**
 * Removes a box and renumbers the rest, moving the items that pointed at later boxes.
 * Items packed in the removed box become unassigned.
 */
export function removeBoxAt(boxes, items, index) {
  const removedNo = String(boxes[index]?.no ?? '');
  const remaining = boxes.filter((_, i) => i !== index);
  const renumber = new Map();
  const next = remaining.map((box, i) => {
    const no = String(i + 1);
    renumber.set(String(box.no), no);
    return { ...box, no };
  });

  const nextItems = (items || []).map((item) => {
    const key = String(item.boxNo ?? '');
    if (!key) return item;
    if (key === removedNo) return { ...item, boxNo: '' };
    return renumber.has(key) ? { ...item, boxNo: renumber.get(key) } : item;
  });

  return { boxes: next, items: nextItems };
}

/** Line items that are not packed in any existing box (only matters with 2+ boxes). */
export function unassignedItems(boxes, items) {
  if (!Array.isArray(boxes) || boxes.length < 2) return [];
  const nos = new Set(boxes.map((b) => String(b.no)));
  return (items || []).filter((item) => !nos.has(String(item.boxNo ?? '')));
}
