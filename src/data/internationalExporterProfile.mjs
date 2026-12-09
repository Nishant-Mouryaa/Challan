/**
 * Reusable exporter profile, saved per sender and applied to every new
 * invoice for that sender. [key, label, maxLength?]
 */
export const INTERNATIONAL_EXPORTER_PROFILE_FIELDS = [
  ['gstin', 'Exporter GSTIN'],
  ['iecCode', 'IEC code'],
  ['iecBankCode', 'IEC branch code'],
  ['pan', 'PAN'],
  ['adCode', 'Bank AD code'],
  ['adBankAccountNo', 'AD bank account no'],
  ['contactPerson', 'Exporter contact person'],
  ['exporterEmail', 'Exporter email'],
  ['exporterMobile', 'Exporter mobile'],
  ['stateOfOrigin', 'State of origin'],
  ['districtOfOrigin', 'District of origin'],
  ['portOfLoading', 'Port of loading'],
  ['signatoryName', 'Authorised signatory'],
  ['signatoryDesignation', 'Signatory designation'],
  ['signatoryMobile', 'Signatory mobile'],
  // habits: filled in for every new invoice, not cleared when the sender changes
  ['carrier', 'Usual courier'],
  ['carrierName', 'Courier name (if other)'],
  ['currencyCode', 'Usual currency'],
  ['declaration', 'Invoice declaration', 600],
];

/** Profile keys that have their own inputs elsewhere on the form. */
export const PROFILE_FIELDS_WITH_OWN_INPUT = [
  'carrier',
  'carrierName',
  'currencyCode',
  'declaration',
];

/** Keys that are habits of the shipper, not identity of one exporter. */
export const PROFILE_PREFERENCE_FIELDS = [
  'carrier',
  'carrierName',
  'currencyCode',
  'declaration',
];
