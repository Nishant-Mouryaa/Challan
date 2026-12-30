export const SHIPPING_ADDRESS_FIELDS = {
  origin: ['consignorDetails', 'city'],
  destination: ['consigneeDetails', 'country'],
  portOfDischarge: ['consigneeDetails', 'city'],
  finalDestination: ['consigneeDetails', 'country'],
};

// Previously saved nonempty values remain in place until explicitly edited.
export function applyShippingAddressDefaults(invoice) {
  const auto = { ...(invoice.shippingAutoFields || {}) };
  const manual = invoice.shippingManualFields || {};
  const next = { ...invoice };
  for (const [key, [party, field]] of Object.entries(SHIPPING_ADDRESS_FIELDS)) {
    if (manual[key]) continue;
    if (next[key] && !Object.prototype.hasOwnProperty.call(auto, key)) continue;
    if (Object.prototype.hasOwnProperty.call(auto, key) && next[key] !== auto[key]) continue;
    const value = String(next[party]?.[field] || '').trim();
    next[key] = value;
    auto[key] = value;
  }
  return { ...next, shippingAutoFields: auto };
}

export function setManualShippingField(invoice, key, value) {
  return {
    ...invoice,
    [key]: value,
    shippingManualFields: { ...invoice.shippingManualFields, [key]: true },
  };
}
