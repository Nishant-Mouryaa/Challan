import React from 'react';




import InternationalInvoiceItems from "../InternationalInvoiceItems";













import { FormSection } from "./formFields";


export default function InvoiceItemsSection({
  invoiceData,
  addItem,
  removeItem,
  updateItem,
  step,
  loading,
  items,
  boxes,
}) {
  return (
<FormSection
                id="invoice-items"
                number="05"
                activeStep={step}
                title="Goods and line items"
                description="Descriptions, HSN codes, quantities, and pricing."
              >
                <InternationalInvoiceItems
                  modeId={invoiceData.mode}
                  currencyCode={invoiceData.currencyCode}
                  items={items}
                  boxes={boxes}
                  onItemChange={updateItem}
                  onAddItem={addItem}
                  onRemoveItem={removeItem}
                  disabled={loading}
                />
              </FormSection>
  );
}
