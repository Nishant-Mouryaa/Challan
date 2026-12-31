/**
 * Couriers used for international shipments. The chosen carrier drives the
 * name printed on letters/declarations and which authority letter is
 * recommended in the document center.
 *
 * `authorityDoc` ids must match ids in ExportDocumentsModal's DOCUMENTS.
 * Letter wording for non-DHL carriers is a draft: confirm with the carrier.
 */
export const CARRIERS = {
  dhl: {
    id: 'dhl',
    label: 'DHL Express',
    legalName: 'DHL EXPRESS LTD',
    displayName: 'DHL Express (India) Pvt. Ltd.',
    short: 'DHL',
    authorityDoc: 'letter',
    hasSli: true,
  },
  fedex: {
    id: 'fedex',
    label: 'FedEx',
    legalName: 'FEDEX EXPRESS TRANSPORTATION AND SUPPLY CHAIN SERVICES (INDIA) PVT LTD',
    displayName: 'FedEx Express Transportation and Supply Chain Services (India) Pvt. Ltd.',
    short: 'FEDEX',
    authorityDoc: 'fedex_authorization',
    hasSli: true,
  },
  ups: {
    id: 'ups',
    label: 'UPS',
    legalName: 'UPS EXPRESS PVT LTD',
    displayName: 'M/s. UPS Express Pvt Ltd',
    short: 'UPS',
    authorityDoc: 'export_authority',
    hasSli: true,
  },
  aramex: {
    id: 'aramex',
    label: 'Aramex',
    legalName: 'ARAMEX INDIA PVT LTD',
    displayName: 'Aramex India Pvt. Ltd.',
    short: 'ARAMEX',
    authorityDoc: 'export_authority',
    hasSli: true,
  },
  dtdc: {
    id: 'dtdc',
    label: 'DTDC',
    legalName: 'DTDC EXPRESS LTD',
    displayName: 'DTDC Express Ltd.',
    short: 'DTDC',
    authorityDoc: 'export_authority',
    hasSli: true,
  },
  other: {
    id: 'other',
    label: 'Other courier',
    legalName: '',
    displayName: '',
    short: 'COURIER',
    authorityDoc: 'export_authority',
    hasSli: true,
  },
};

export const CARRIER_LIST = Object.values(CARRIERS);

/**
 * Resolve the carrier of an invoice. Invoices saved before this field existed
 * were all DHL, so an empty value falls back to DHL.
 */
export const getCarrier = (inv = {}) => {
  const base = CARRIERS[inv.carrier] || CARRIERS.dhl;
  if (base.id !== 'other') return base;
  const name = String(inv.carrierName || '').trim().toUpperCase();
  const typed = String(inv.carrierName || '').trim();
  return { ...base, legalName: name, displayName: typed, short: name || base.short };
};

/** Document ids worth preparing for this invoice (mode + carrier aware). */
export const recommendedDocIds = (inv = {}, modeDocs = []) => {
  const carrier = getCarrier(inv);
  const ids = ['cert', carrier.authorityDoc];
  modeDocs.forEach((id) => {
    // the self declaration text is about medicines only
    if (id === 'self_decl' && inv.mode !== 'medicine') return;
    // SLI is available for every selected courier.
    if (id === 'sli' && !carrier.hasSli) return;
    ids.push(id);
  });
  return [...new Set(ids)];
};
