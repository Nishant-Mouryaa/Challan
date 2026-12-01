export const CONTRACT_ZONES = [
  { key: 'local', label: 'Local' },
  { key: 'regional', label: 'Regional' },
  { key: 'within_zone', label: 'Within Zone' },
  { key: 'special', label: 'Special / Zonal' },
  { key: 'metro', label: 'Metro' },
  { key: 'roi', label: 'Rest of India' },
];

const CONTRACT_ZONE_KEYS = new Set(
  CONTRACT_ZONES.map(({ key }) => key)
);

export const DEFAULT_CONTRACT_ZONE_POLICY = {
  version: 2,
  localCities: [
    'MUMBAI',
    'MIRA ROAD',
    'BHAYANDAR',
    'MIRA BHAYANDAR',
  ],
  regionalCities: [
    'NAVI MUMBAI',
    'THANE',
    'BHIWANDI',
  ],
  withinZoneCities: [
    'PUNE',
    'NAGPUR',
  ],
  withinZoneStates: ['GUJARAT'],
  pincodeZones: {},
};

const SPECIAL_STATES = new Set([
  'ARUNACHAL PRADESH',
  'ASSAM',
  'MANIPUR',
  'MEGHALAYA',
  'MIZORAM',
  'NAGALAND',
  'SIKKIM',
  'TRIPURA',
  'JAMMU AND KASHMIR',
  'JAMMU & KASHMIR',
  'LADAKH',
  'ANDAMAN AND NICOBAR ISLANDS',
  'ANDAMAN & NICOBAR',
  'LAKSHADWEEP',
]);

export const normalizeZoneText = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\u2010-\u2015\u2212-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function isObject(value) {
  return Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value);
}

export function cleanZonePolicy(input) {
  if (input === undefined || input === null) {
    return { version: 1 };
  }

  if (!isObject(input)) {
    throw new Error('Zone policy must be an object.');
  }

  if (input.version === 1) {
    return { version: 1 };
  }

  if (input.version !== 2) {
    throw new Error('Unsupported zone policy version.');
  }

  const list = (key) => {
    const values = input[key];

    if (!Array.isArray(values) || values.length > 200) {
      throw new Error(`${key} must contain at most 200 entries.`);
    }

    if (
      values.some(
        (value) =>
          typeof value !== 'string' ||
          !value.trim() ||
          value.length > 100
      )
    ) {
      throw new Error(`${key} contains an invalid entry.`);
    }

    return [...new Set(values.map(normalizeZoneText))];
  };

  const policy = {
    version: 2,
    localCities: list('localCities'),
    regionalCities: list('regionalCities'),
    withinZoneCities: list('withinZoneCities'),
    withinZoneStates: list('withinZoneStates'),
    pincodeZones: {},
  };

  const seenCities = new Set();

  for (const key of [
    'localCities',
    'regionalCities',
    'withinZoneCities',
  ]) {
    for (const city of policy[key]) {
      if (seenCities.has(city)) {
        throw new Error(`${city} is assigned to more than one zone.`);
      }
      seenCities.add(city);
    }
  }

  const pins = input.pincodeZones ?? {};

  if (!isObject(pins) || Object.keys(pins).length > 1000) {
    throw new Error(
      'PIN exceptions must be an object with at most 1,000 entries.'
    );
  }

  for (const [pin, zone] of Object.entries(pins)) {
    if (!/^[1-9]\d{5}$/.test(pin)) {
      throw new Error(`Invalid PIN exception: ${pin}.`);
    }

    if (!CONTRACT_ZONE_KEYS.has(zone)) {
      throw new Error(`Invalid zone for PIN ${pin}.`);
    }

    policy.pincodeZones[pin] = zone;
  }

  return policy;
}

export function classifyContractZone(
  destination,
  metroCities,
  inputPolicy
) {
  const policy = cleanZonePolicy(inputPolicy);

  if (policy.version !== 2) {
    throw new Error(
      'Explicit contract classification requires zone policy version 2.'
    );
  }

  const city = normalizeZoneText(destination.city);
  const state = normalizeZoneText(destination.state);
  const pin = String(destination.pincode ?? '').trim();

  if (policy.pincodeZones[pin]) {
    return policy.pincodeZones[pin];
  }

  const maharashtraOrMissing =
    !state || state === 'MAHARASHTRA';

  if (policy.localCities.includes(city)) {
    return maharashtraOrMissing ? 'local' : null;
  }

  if (policy.regionalCities.includes(city)) {
    return maharashtraOrMissing ? 'regional' : null;
  }

  if (policy.withinZoneCities.includes(city)) {
    return maharashtraOrMissing ? 'within_zone' : null;
  }

  if (state && policy.withinZoneStates.includes(state)) {
    return 'within_zone';
  }

  if (state === 'MAHARASHTRA') {
    return null;
  }

  if (!state) {
    return null;
  }

  if (SPECIAL_STATES.has(state)) {
    return 'special';
  }

  const metros = String(metroCities || '')
    .split(',')
    .map(normalizeZoneText)
    .filter(Boolean);

  if (city && metros.includes(city)) {
    return 'metro';
  }

  return 'roi';
}
