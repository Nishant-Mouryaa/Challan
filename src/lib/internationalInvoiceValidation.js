import { CURRENCIES } from '../data/currencies';

const isNonEmptyString = (value) =>
  typeof value === 'string' && value.trim().length > 0;

const isOptionalPositiveNumber = (value) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Number.isFinite(Number(value)) && Number(value) > 0);

export function getInternationalInvoiceValidationError(invoice) {
  if (!invoice || typeof invoice !== 'object' || Array.isArray(invoice)) {
    return 'Invoice data is required.';
  }

  if (!isNonEmptyString(invoice.invoiceNo)) return 'Invoice number is required.';
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(String(invoice.invoiceDate || '')) ||
    !Number.isFinite(Date.parse(invoice.invoiceDate)) ||
    new Date(invoice.invoiceDate).toISOString().slice(0, 10) !== invoice.invoiceDate
  ) {
    return 'Enter a valid invoice date.';
  }
  if (!isNonEmptyString(invoice.carrier)) return 'Courier is required.';
  if (invoice.carrier === 'other' && !isNonEmptyString(invoice.carrierName)) {
    return 'Courier company name is required when using another courier.';
  }

  const consignee = invoice.consigneeDetails || {};
  if (!isNonEmptyString(consignee.name)) return 'Recipient name is required.';
  if (!isNonEmptyString(consignee.country)) return 'Recipient country is required.';

  const currencyCode = String(invoice.currencyCode || '').trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(CURRENCIES, currencyCode)) {
    return 'Select a supported invoice currency.';
  }

  if (!Array.isArray(invoice.items) || invoice.items.length === 0) {
    return 'Add at least one invoice item.';
  }

  for (let index = 0; index < invoice.items.length; index += 1) {
    const item = invoice.items[index] || {};
    const itemNumber = index + 1;
    if (!isNonEmptyString(item.description)) {
      return `Description is required for item ${itemNumber}.`;
    }
    if (!/^\d{4,10}$/.test(String(item.hsnCode || '').trim())) {
      return `Enter a valid 4-10 digit HSN code for item ${itemNumber}.`;
    }
    if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
      return `Quantity must be greater than zero for item ${itemNumber}.`;
    }
    if (
      item.ratePerPiece === undefined ||
      item.ratePerPiece === null ||
      item.ratePerPiece === '' ||
      !Number.isFinite(Number(item.ratePerPiece)) ||
      Number(item.ratePerPiece) < 0
    ) {
      return `Enter a valid non-negative rate for item ${itemNumber}.`;
    }
  }

  const consignor = invoice.consignorDetails || {};
  const gstin = String(consignor.gstin || '').trim();
  if (
    gstin &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i.test(gstin)
  ) {
    return 'Enter a valid 15-character GSTIN.';
  }

  const aadhaar = String(consignor.aadhaar || '').replace(/[\s-]/g, '');
  if (aadhaar && !/^\d{12}$/.test(aadhaar)) {
    return 'Aadhaar number must contain 12 digits.';
  }

  for (const [label, value] of [
    ['IEC', invoice.iecCode],
    ['IEC', invoice.modeDetails?.iec],
  ]) {
    const code = String(value || '').trim();
    if (code && !/^[A-Z0-9]{10}$/i.test(code)) {
      return `${label} must contain 10 letters or digits.`;
    }
  }

  const pan = String(invoice.pan || '').trim();
  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(pan)) {
    return 'Enter a valid 10-character PAN.';
  }

  for (const [label, value] of [
    ['Net weight', invoice.netWeight],
    ['Gross weight', invoice.grossWeight],
  ]) {
    if (!isOptionalPositiveNumber(value)) {
      return `${label} must be a positive number when provided.`;
    }
  }

  if (
    invoice.totalPackages !== undefined &&
    invoice.totalPackages !== null &&
    invoice.totalPackages !== '' &&
    (!Number.isInteger(Number(invoice.totalPackages)) ||
      Number(invoice.totalPackages) <= 0)
  ) {
    return 'Package count must be a positive whole number when provided.';
  }

  return '';
}
