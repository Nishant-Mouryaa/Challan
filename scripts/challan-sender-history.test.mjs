import test from 'node:test';
import assert from 'node:assert/strict';
import { collectPreviousSenders } from '../src/utils/challanSenderHistory.mjs';

test('keeps distinct addresses and deduplicates repeated senders across batches', () => {
  const seen = new Set();
  const row = (company, address, pin) => ({ payload: { senderDetails: { company, address, pin } } });
  const first = collectPreviousSenders([row(' Acme ', '1 Main Road', '110001'), row('', 'Road', '')], seen);
  const second = collectPreviousSenders([row('acme', '1  main road', '110001'), row('Acme', '2 Main Road', '110002')], seen);
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal(second[0].details.address, '2 Main Road');
});

test('respects the remaining result limit', () => {
  const rows = ['A', 'B'].map((company) => ({ payload: { senderDetails: { company, address: 'Road' } } }));
  assert.equal(collectPreviousSenders(rows, new Set(), 1).length, 1);
});
