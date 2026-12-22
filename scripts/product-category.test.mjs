import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestClassification } from '../src/utils/productCategory.mjs';

test('suggests HSN codes from product names', () => {
  const cases = {
    'Dell Inspiron 15 Laptop': '84713010', 'HP laptop charger 65W': '85044030', 'Wildcraft laptop bag': '42029200',
    'Dolo 650 mg Tablet': '30049099', 'Samsung Galaxy Tab S9': '84713090', 'Mens cotton T-shirt': '61091000',
    'Mens formal shirt': '62052000', 'Apple iPhone 15': '85171300', 'Haldiram bhujia': '21069099', 'Noise smartwatch': '85176290',
  };
  for (const [name, code] of Object.entries(cases)) assert.equal(suggestClassification(name)?.hsnCode, code, name);
  assert.equal(suggestClassification('Unknown thing'), null);
  assert.equal(suggestClassification('XPS 13', 'Electronics > Computers > Laptop')?.hsnCode, '84713010');
});
