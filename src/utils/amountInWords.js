/**
 * Convert amount in rupees to words
 * Example: 47200 -> "Rupees Forty Seven Thousand Two Hundred Only"
 */

const ones = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
];

const teens = [
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const tens = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

const scales = ['', 'Thousand', 'Lakh', 'Crore'];

const convertTwoDigits = (num) => {
  if (num === 0) return '';
  if (num < 10) return ones[num];
  if (num < 20) return teens[num - 10];
  return tens[Math.floor(num / 10)] + (num % 10 !== 0 ? ' ' + ones[num % 10] : '');
};

const convertThreeDigits = (num) => {
  let result = '';
  if (num >= 100) {
    result += ones[Math.floor(num / 100)] + ' Hundred';
    num %= 100;
    if (num !== 0) result += ' ' + convertTwoDigits(num);
  } else {
    result = convertTwoDigits(num);
  }
  return result;
};

export const convertAmountToWords = (amount, currencyPrefix = 'Rupees') => {
  if (amount === 0) return 'Zero';
  if (amount < 0) {
    return 'Negative ' + convertAmountToWords(Math.abs(amount), currencyPrefix);
  }

  const parts = [];
  let scaleIndex = 0;

  while (amount > 0 && scaleIndex < scales.length) {
    const part = amount % 1000;
    if (part !== 0) {
      const partWords = convertThreeDigits(part);
      if (scales[scaleIndex]) {
        parts.unshift(partWords + ' ' + scales[scaleIndex]);
      } else {
        parts.unshift(partWords);
      }
    }
    amount = Math.floor(amount / 1000);
    scaleIndex++;
  }

  const words = parts.join(' ').trim();
  return currencyPrefix ? `${currencyPrefix} ${words}` : words;
};



/* ------------------------------------------------------------------
   Invoice amounts in foreign currencies
   ------------------------------------------------------------------ */

const INTL_SCALES = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

/** Whole number in words using the international system (million, billion). */
const wholeToWordsIntl = (value) => {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return 'Zero';
  const parts = [];
  let scale = 0;
  while (n > 0 && scale < INTL_SCALES.length) {
    const chunk = n % 1000;
    if (chunk) {
      parts.unshift(
        `${convertThreeDigits(chunk)}${INTL_SCALES[scale] ? ` ${INTL_SCALES[scale]}` : ''}`
      );
    }
    n = Math.floor(n / 1000);
    scale++;
  }
  return parts.join(' ');
};

/** Whole number in words using lakh / crore. Handles any size. */
const wholeToWordsIndian = (value) => {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return 'Zero';
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const parts = [];
  if (crore) parts.push(`${wholeToWordsIndian(crore)} Crore`);
  if (lakh) parts.push(`${convertTwoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${convertTwoDigits(thousand)} Thousand`);
  if (n) parts.push(convertThreeDigits(n));
  return parts.join(' ');
};

/**
 * Invoice total in words, keeping the decimals.
 *   amountToWords(1250.75, { name: 'US DOLLARS', minor: 'CENTS' })
 *   -> "ONE THOUSAND TWO HUNDRED FIFTY AND SEVENTY FIVE CENTS US DOLLARS"
 * Rupees use lakh/crore; every other currency uses million/billion.
 */
export const amountToWords = (
  amount,
  { code = '', name = '', minor = '' } = {}
) => {
  const total = Math.round((Number(amount) || 0) * 100);
  const whole = Math.floor(Math.abs(total) / 100);
  const cents = Math.abs(total) % 100;
  const indian = String(code).toUpperCase() === 'INR';

  let words = indian ? wholeToWordsIndian(whole) : wholeToWordsIntl(whole);
  if (total < 0) words = `Minus ${words}`;
  if (cents) {
    words += minor
      ? ` and ${convertTwoDigits(cents)} ${minor}`
      : ` and ${String(cents).padStart(2, '0')}/100`;
  }
  const label = name || code;
  return `${words}${label ? ` ${label}` : ''}`.toUpperCase();
};
