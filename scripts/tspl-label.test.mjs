import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTsplJob, packBitmap, DOTS_WIDTH, DOTS_HEIGHT } from '../src/utils/tsplLabel.mjs';

test('black pixels become 0 bits', () => {
  const rgba = new Uint8ClampedArray(8 * 4).fill(255);
  rgba.set([0, 0, 0, 255], 0);
  assert.deepEqual([...packBitmap(rgba, 8, 1)], [0x7f]);
});

test('job has header, full bitmap and print command', () => {
  const bitmap = new Uint8Array((DOTS_WIDTH / 8) * DOTS_HEIGHT);
  const text = new TextDecoder('latin1').decode(buildTsplJob(bitmap));
  assert.ok(text.startsWith('SIZE 76.2 mm,101.6 mm\r\n'));
  assert.ok(text.includes('BITMAP 0,0,72,812,0,'));
  assert.ok(text.endsWith('\r\nPRINT 1,1\r\n'));
});
