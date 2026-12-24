import test from 'node:test';
import assert from 'node:assert/strict';
import { findHsnSuggestions } from '../src/utils/hsnSuggestions.mjs';

const codes = [
  { code: '63041910', description: 'Cotton bedsheet set' },
  { code: '52041140', description: 'Cotton sewing thread' },
  { code: '69120023', description: 'Ceramic mug' },
  { code: 'bad', description: 'Cotton sewing thread' },
];

test('matches product descriptions and ranks the more specific result first', () => {
  assert.equal(findHsnSuggestions('cotton sewing thread', codes)[0].code, '52041140');
  assert.equal(findHsnSuggestions('ceramic mugs', codes)[0].code, '69120023');
});

test('returns no suggestion for unknown or empty descriptions', () => {
  assert.deepEqual(findHsnSuggestions('', codes), []);
  assert.deepEqual(findHsnSuggestions('unknown widget', codes), []);
});

test('excludes invalid and duplicate codes', () => {
  const results = findHsnSuggestions('cotton sewing thread', [...codes, codes[1]]);
  assert.equal(results.filter((entry) => entry.code === '52041140').length, 1);
  assert.ok(results.every((entry) => /^\d{4}$|^\d{6}$|^\d{8}$/.test(entry.code)));
});
