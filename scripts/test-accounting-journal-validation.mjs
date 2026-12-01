import assert from 'node:assert/strict';

import {
  parseMoneyToMinor,
  formatMinorAsMoney,
  validateJournalLines,
  buildReversalLines,
} from '../src/lib/accounting/journalValidation.mjs';

const workspaceId = '11111111-1111-4111-8111-111111111111';
const otherWorkspaceId = '22222222-2222-4222-8222-222222222222';

const accountA = '33333333-3333-4333-8333-333333333333';
const accountB = '44444444-4444-4444-8444-444444444444';
const clientId = '55555555-5555-4555-8555-555555555555';
const vendorId = '66666666-6666-4666-8666-666666666666';

const balanced = [
  {
    accountId: accountA,
    clientId,
    debit: '118.00',
    credit: '0.00',
    narration: 'Source document',
  },
  {
    accountId: accountB,
    debit: '0.00',
    credit: '118.00',
  },
];

assert.equal(parseMoneyToMinor('0'), 0n);
assert.equal(parseMoneyToMinor('0.01'), 1n);
assert.equal(parseMoneyToMinor('0.10'), 10n);
assert.equal(parseMoneyToMinor('20.5'), 2050n);
assert.equal(parseMoneyToMinor('20000.00'), 2000000n);
assert.equal(
  parseMoneyToMinor('0.10') + parseMoneyToMinor('0.20'),
  parseMoneyToMinor('0.30')
);
assert.equal(
  parseMoneyToMinor('9999999999999999.99'),
  999999999999999999n
);
assert.equal(formatMinorAsMoney(1n), '0.01');
assert.equal(formatMinorAsMoney(2000000n), '20000.00');

for (const invalid of [
  20,
  null,
  undefined,
  '',
  '-1.00',
  '1.001',
  '1e3',
  '1,000.00',
  '₹100',
  'NaN',
  'Infinity',
  '10000000000000000.00',
]) {
  assert.throws(() => parseMoneyToMinor(invalid));
}

const journal = validateJournalLines(balanced, workspaceId);

assert.equal(journal.totalDebit, '118.00');
assert.equal(journal.totalCredit, '118.00');
assert.equal(journal.lines[0].workspaceId, workspaceId);
assert.equal(journal.lines[0].clientId, clientId);
assert.equal(journal.lines[0].lineNo, 1);
assert.equal(journal.lines[1].vendorId, null);
assert.doesNotThrow(() => JSON.stringify(journal));
assert.equal(balanced[0].workspaceId, undefined);
assert.equal(balanced[0].debit, '118.00');

assert.throws(() =>
  validateJournalLines(
    [
      balanced[0],
      { ...balanced[1], credit: '117.99' },
    ],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines(
    [
      { ...balanced[0], credit: '1.00' },
      balanced[1],
    ],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines(
    [
      ...balanced,
      {
        accountId: accountA,
        debit: '0.00',
        credit: '0.00',
      },
    ],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines(
    [
      { ...balanced[0], workspaceId: otherWorkspaceId },
      balanced[1],
    ],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines(
    [
      { ...balanced[0], vendorId },
      balanced[1],
    ],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines(
    [{ ...balanced[0], accountId: 'invalid' }, balanced[1]],
    workspaceId
  )
);
assert.throws(() =>
  validateJournalLines([balanced[0]], workspaceId)
);

const reversal = buildReversalLines(balanced, workspaceId);

assert.equal(reversal[0].debit, '0.00');
assert.equal(reversal[0].credit, '118.00');
assert.equal(reversal[0].clientId, clientId);
assert.equal(reversal[1].debit, '118.00');
assert.equal(reversal[1].credit, '0.00');

const validatedReversal = validateJournalLines(
  reversal,
  workspaceId
);

assert.equal(validatedReversal.totalDebit, '118.00');
assert.equal(validatedReversal.totalCredit, '118.00');

for (let index = 0; index < balanced.length; index += 1) {
  const originalNet =
    parseMoneyToMinor(balanced[index].debit) -
    parseMoneyToMinor(balanced[index].credit);
  const reversedNet =
    parseMoneyToMinor(reversal[index].debit) -
    parseMoneyToMinor(reversal[index].credit);

  assert.equal(originalNet + reversedNet, 0n);
}

console.log('Accounting journal-validation tests passed.');
