// The barcode's position tells us where the rest of the receipt is.
export function receiptArea(position, maxWidth, maxHeight) {
  const points = Object.values(position);
  const left = Math.min(...points.map((p) => p.x));
  const right = Math.max(...points.map((p) => p.x));
  const top = Math.min(...points.map((p) => p.y));
  const size = right - left;
  const x = Math.max(0, left - 0.7 * size);
  const y = Math.max(0, top - 0.2 * size);
  return {
    x, y,
    width: Math.min(maxWidth, right + 0.35 * size) - x,
    height: Math.min(maxHeight, top + 2.1 * size) - y,
  };
}
