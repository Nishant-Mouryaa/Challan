import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBarcode, decodeRetailFrame } from '../src/utils/retailBarcode.mjs';

const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const invert = (bits) => [...bits].map((bit) => bit === '0' ? '1' : '0').join('');
const G = L.map((bits) => [...invert(bits)].reverse().join(''));
const parity = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

function frame(code, reverse = false) {
  const is13 = code.length === 13;
  const left = is13 ? code.slice(1, 7) : code.slice(0, 4);
  const right = is13 ? code.slice(7) : code.slice(4);
  const kinds = is13 ? parity[Number(code[0])] : 'LLLL';
  const bits = '101' + [...left].map((n, i) => (kinds[i] === 'L' ? L : G)[Number(n)]).join('') +
    '01010' + [...right].map((n) => invert(L[Number(n)])).join('') + '101';
  let line = '0'.repeat(12) + bits + '0'.repeat(12);
  if (reverse) line = [...line].reverse().join('');
  const width = line.length * 3, height = 10;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    data.fill(line[Math.floor(x / 3)] === '1' ? 0 : 255, i, i + 3);
    data[i + 3] = 255;
  }
  return { width, height, data };
}

test('validates and normalizes GTINs', () => {
  assert.equal(normalizeBarcode('036000291452'), normalizeBarcode('0036000291452'));
  assert.equal(normalizeBarcode('4006381333932'), '');
  assert.equal(normalizeBarcode('abc'), '');
});

test('reads EAN-13 and EAN-8 in either direction', () => {
  for (const code of ['4006381333931', '96385074', '0036000291452']) {
    assert.equal(decodeRetailFrame(frame(code)), code);
    assert.equal(decodeRetailFrame(frame(code, true)), code);
  }
});
