import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suggestProductClassification, rankTariffItems } from '../src/utils/productClassification.mjs';

test('distinguishes devices, accessories and common goods', () => {
  const cases = {
    'Dell Inspiron 15 Laptop': '8471', 'HP laptop charger 65W': '8504',
    'Wildcraft laptop bag': '4202', 'Laptop sleeve': '4202',
    'Samsung Galaxy S25': '8517', 'Apple iPhone 15 case': '4202',
    'Samsung Galaxy Tab S9': '8471', 'wireless mouse': '8471',
    'cotton T-shirt': '6109', 'exercise book': '4820', 'office chair': '9401',
    'potato chips': '2005', 'Dolo 650 mg Tablet': '3004',
  };
  for (const [name, heading] of Object.entries(cases)) {
    assert.equal(suggestProductClassification(name)?.heading, heading, name);
  }
  assert.equal(suggestProductClassification('Unknown thing'), null);
  assert.equal(suggestProductClassification('XPS 13', 'Electronics > Computers > Laptop')?.heading, '8471');
  assert.equal(suggestProductClassification('screen protector')?.heading, '');
});

test('directory suggestions exclude unrelated device accessories and deduplicate codes', () => {
  const directory = JSON.parse(readFileSync(new URL('../public/hsn-codes.json', import.meta.url)));
  const matches = rankTariffItems(directory, suggestProductClassification('Dell laptop'), 'Dell laptop');
  assert.ok(matches.every((match) => match.code.startsWith('8471') && /laptop|notebook/i.test(match.description)));
  const accessories = rankTariffItems(directory, suggestProductClassification('wireless mouse'), 'wireless mouse');
  assert.ok(accessories.length > 0);
  assert.ok(accessories.every((match) => /mouse/i.test(match.description)));
  assert.equal(new Set(accessories.map((match) => match.code)).size, accessories.length);
});
