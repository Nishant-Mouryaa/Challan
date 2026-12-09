/** Currency details used for words, formatting and country suggestions. */
export const CURRENCIES = {
  USD: { name: 'US DOLLARS', minor: 'CENTS' },
  EUR: { name: 'EURO', minor: 'CENTS' },
  GBP: { name: 'POUNDS STERLING', minor: 'PENCE' },
  AED: { name: 'UAE DIRHAMS', minor: 'FILS' },
  AUD: { name: 'AUSTRALIAN DOLLARS', minor: 'CENTS' },
  CAD: { name: 'CANADIAN DOLLARS', minor: 'CENTS' },
  SGD: { name: 'SINGAPORE DOLLARS', minor: 'CENTS' },
  CHF: { name: 'SWISS FRANCS', minor: 'RAPPEN' },
  JPY: { name: 'JAPANESE YEN', minor: '' },
  CNY: { name: 'CHINESE YUAN', minor: 'FEN' },
  HKD: { name: 'HONG KONG DOLLARS', minor: 'CENTS' },
  NZD: { name: 'NEW ZEALAND DOLLARS', minor: 'CENTS' },
  SAR: { name: 'SAUDI RIYALS', minor: 'HALALAS' },
  QAR: { name: 'QATARI RIYALS', minor: 'DIRHAMS' },
  MYR: { name: 'MALAYSIAN RINGGIT', minor: 'SEN' },
  THB: { name: 'THAI BAHT', minor: 'SATANG' },
  ZAR: { name: 'SOUTH AFRICAN RAND', minor: 'CENTS' },
  INR: { name: 'INDIAN RUPEES', minor: 'PAISE' },
};

const EUROZONE = [
  'austria', 'belgium', 'croatia', 'cyprus', 'estonia', 'finland', 'france',
  'germany', 'greece', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg',
  'malta', 'netherlands', 'portugal', 'slovakia', 'slovenia', 'spain',
];

const COUNTRY_CURRENCY = {
  usa: 'USD', us: 'USD', 'united states': 'USD', 'united states of america': 'USD',
  uk: 'GBP', 'united kingdom': 'GBP', england: 'GBP', scotland: 'GBP', wales: 'GBP',
  uae: 'AED', 'united arab emirates': 'AED', dubai: 'AED',
  australia: 'AUD', canada: 'CAD', singapore: 'SGD', switzerland: 'CHF',
  japan: 'JPY', china: 'CNY', 'hong kong': 'HKD', 'new zealand': 'NZD',
  'saudi arabia': 'SAR', qatar: 'QAR', malaysia: 'MYR', thailand: 'THB',
  'south africa': 'ZAR',
  ...Object.fromEntries(EUROZONE.map((c) => [c, 'EUR'])),
};

/** Suggested currency code for a country name, or '' when unknown. */
export const currencyForCountry = (country) =>
  COUNTRY_CURRENCY[String(country || '').trim().toLowerCase()] || '';

export const currencyName = (code) => CURRENCIES[String(code || '').toUpperCase()]?.name || '';

/** Indian grouping only for rupees; everything else uses 1,234,567.89. */
export const localeForCurrency = (code) =>
  String(code || '').toUpperCase() === 'INR' ? 'en-IN' : 'en-US';

export const formatMoney = (amount, code) =>
  (Number(amount) || 0).toLocaleString(localeForCurrency(code), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Round to 2 decimals without binary float drift (0.1 * 3 etc.). */
export const round2 = (n) => {
  const v = Number(n) || 0;
  return Number(`${Math.round(Number(`${v}e2`))}e-2`);
};
