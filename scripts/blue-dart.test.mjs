import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlueDartNumber, parseBlueDartText, parseBlueDartAddress, blueDartReceiverArea, parseBlueDartUnheadedAddress, parseBlueDartContact, blueDartUnheadedArea } from '../src/utils/blueDart.mjs';

test('reads Blue Dart AWBs from printed and handwritten labels', () => {
  for (const number of ['36608105100', '36608105111', '36608105122', '36608105155', '36608105004']) {
    assert.equal(parseBlueDartText('BLUE DART\nAWB# :-' + number).number, number);
    assert.equal(parseBlueDartText('# ' + number + ' #').number, number);
  }
  assert.equal(parseBlueDartNumber('9280234971x'), null);
  assert.equal(parseBlueDartText('Contact number: 9990663405').number, null);
});

test('reads dimensions and actual weight, leaving missing measurements blank', () => {
  const result = parseBlueDartText('AWB# :-36608105155\n24 x 13 x 12\n0.691 kg');
  assert.deepEqual([result.lengthCm, result.widthCm, result.heightCm, result.weightKg], ['24', '13', '12', '0.691']);
  assert.equal(parseBlueDartText('Actual weight: 250 g').weightKg, '0.25');
  assert.equal(parseBlueDartText('AWB# :-36608105004').weightKg, '');
});

test('reads a recipient label with a PIN and state', () => {
  const result = parseBlueDartAddress('To,\nChandra Shekhar Jaiswal\nA1104 Definer Hilife\nBangalore 560036\nKarnataka\nMOBILE NO. 7676737363');
  assert.equal(result.recipientName, 'Chandra Shekhar Jaiswal');
  assert.equal(result.pincode, '560036');
  assert.equal(result.state, 'Karnataka');
});

test('reads shipping column and contact sticker separately', () => {
  const result = parseBlueDartAddress('Shipping Address\nLaxai Life Sciences Pvt Ltd\nBuilding 900, Synergy square I\nGenome valley, Turkapally, Shameerpet\nHyderabad\n500078\nState Name & Code: Telangana\nMr. Sivanagaraju Bejawada');
  assert.equal(result.recipientName, 'Laxai Life Sciences Pvt Ltd');
  assert.equal(result.city, 'Hyderabad');
  assert.equal(result.pincode, '500078');
  assert.equal(result.state, 'Telangana');
  assert.equal(result.contactName, 'Sivanagaraju Bejawada');
});

test('locates shipping column to the right of bill-to', () => {
  const area = blueDartReceiverArea([
    { text: 'Bill To Party', bbox: { x0: 80, y0: 400, x1: 220, y1: 425 } },
    { text: 'Shipping Address', bbox: { x0: 750, y0: 400, x1: 920, y1: 425 } },
    { text: 'Invoice #73319915', bbox: { x0: 1250, y0: 390, x1: 1450, y1: 420 } },
  ], 1600, 900);
  assert.ok(area.x > 700 && area.x + area.width < 1250);
});


test('reads centered address without a heading', () => {
  const r = parseBlueDartUnheadedAddress('Invoice #73319916\nBharat Petroleum Corporation Limited\n4th Floor, Business process Excellence Services\nBehind Cidco Garden, Plot No.6, Sector-2, Kharghar\nNavi Mumbai - 410210, Maharashtra, India\nDesk number 1800-224221\nContact Person: Mr. A. K. Mittal / Ph # 9873166583');
  assert.equal(r.recipientName, 'Bharat Petroleum Corporation Limited');
  assert.equal(r.city, 'Navi Mumbai');
  assert.equal(r.state, 'Maharashtra');
  assert.equal(r.pincode, '410210');
  assert.match(r.address, /Kharghar/);
  assert.deepEqual(parseBlueDartContact('Contact Person: Mr. A. K. Mittal / Ph # 9873166583'), {
    contactName: 'A. K. Mittal', recipientPhone: '9873166583',
  });
});

test('reads separate contact sticker and invoice reference', () => {
  assert.deepEqual(parseBlueDartContact('Ms./Mrs. Padma D\nPh # 8790432715 / 9885543865'), {
    contactName: 'Padma D', recipientPhone: '8790432715 / 9885543865',
  });
  assert.equal(parseBlueDartText('Invoice #73319888').bookingReference, '73319888');
});

test('locates an unheaded destination without selecting sender PIN', () => {
  const line = (text, x0, y0, x1, y1) => ({ text, bbox: { x0, y0, x1, y1 } });
  const area = blueDartUnheadedArea([
    line('Bharat Petroleum Corporation Limited', 610, 130, 1100, 155),
    line('Navi Mumbai - 410210, Maharashtra, India', 600, 260, 1130, 285),
    line('Bruker India Scientific Pvt Ltd', 10, 580, 520, 610),
    line('Mumbai 400093', 30, 720, 370, 740),
  ], 1600, 900);
  assert.ok(area && area.x > 350 && area.y < 130);
});
