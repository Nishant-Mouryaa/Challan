

export const SECTION_LINKS = [
  ['invoice-details', 'Invoice'],
  ['sender-details', 'Sender'],
  ['receiver-details', 'Recipient'],
  ['shipping-details', 'Shipping'],
  ['invoice-items', 'Items'],
];

// Match validation messages to the section containing the relevant fields.
export const validationStep = (message) => {
  if (/recipient/i.test(message)) return 2;
  if (/item|quantity|rate for/i.test(message)) return 4;
  if (/weight|package count/i.test(message)) return 3;
  if (/GSTIN|Aadhaar|IEC|PAN/i.test(message)) return 1;
  return 0;
};

/* =========================================================
   FORM
   ========================================================= */

export const NUMBER_MODE_KEY = 'intlInvoiceNumberMode';

export const readNumberMode = () => {
  if (typeof window === 'undefined') return 'auto';
  try {
    return window.localStorage.getItem(NUMBER_MODE_KEY) === 'manual'
      ? 'manual'
      : 'auto';
  } catch {
    return 'auto';
  }
};

/** What a copied invoice should NOT carry over from the original. */
export const cloneFromInvoice = (source) => {
  const {
    id,
    createdAt,
    updatedAt,
    invoiceNo,
    awbNo,
    mawbNo,
    buyersOrderNo,
    otherRef,
    netWeight,
    grossWeight,
    dimensionalWeight,
    totalPackages,
    boxes,
    supportingDocuments,
    ...rest
  } = source;

  return {
    ...rest,
    invoiceDate: new Date().toISOString().split('T')[0],
    items: (source.items || []).map((item) => ({
      ...item,
      returnOrder: '',
      actualWeight: '',
      volWeight: '',
      boxNo: '',
    })),
  };
};
