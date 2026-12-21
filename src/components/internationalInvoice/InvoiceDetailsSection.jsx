import React from 'react';


import s from "../../styles/invoiceWorkspace.module.css";













import { CARRIER_LIST } from "../../data/carriers";
import { CURRENCIES, currencyName } from "../../data/currencies";
import { InputField, FormSection } from "./formFields";


export default function InvoiceDetailsSection({
  invoiceData,
  updateInvoiceData,
  step,
  numberMode,
  numberNotice,
  setNumberNotice,
  savedInvoiceId,
  isEditing,
  chooseNumberMode,
  checkNumber,
  rootField,
}) {
  return (
<FormSection
                id="invoice-details"
                number="01"
                activeStep={step}
                title="Invoice details"
                description="Basic references, invoice date, and currency."
              >
                <div className={s.gridTwo}>
                  <div className={`${s.field} ${s.numberField}`}>
                    <div className={s.numberFieldHeader}>
                      <label htmlFor="invoice-invoiceNo">
                        Invoice number<span className={s.required}> *</span>
                      </label>

                    {!isEditing && !savedInvoiceId && (
                      <div className={s.numberModeControl} role="radiogroup" aria-label="Invoice number entry mode">
                        {[
                          ['auto', 'Auto'],
                          ['manual', 'Manual'],
                        ].map(([value, label]) => (
                          <label
                            key={value}
                            className={
                              numberMode === value ? s.segmentSelected : ''
                            }
                          >
                            <input
                              type="radio"
                              name="invoiceNumberMode"
                              value={value}
                              checked={numberMode === value}
                              onChange={() => chooseNumberMode(value)}
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    )}
                    </div>

                    <input
                      id="invoice-invoiceNo"
                      type="text"
                      value={invoiceData.invoiceNo ?? ''}
                      readOnly={
                        numberMode === 'auto' && !isEditing && !savedInvoiceId
                      }
                      onChange={(event) => {
                        setNumberNotice('');
                        updateInvoiceData({ invoiceNo: event.target.value });
                      }}
                      onBlur={checkNumber}
                      placeholder="e.g. 61056923/25-26"
                      aria-describedby="invoice-number-hint"
                    />

                    <span id="invoice-number-hint" className={s.fieldHint} role="status">
                      {numberNotice ||
                        (numberMode === 'auto' && !isEditing && !savedInvoiceId
                          ? 'Next number in your series. Switch to Manual to type your own.'
                          : 'Must be different from every other invoice number.')}
                    </span>
                  </div>

                  {rootField('invoiceDate', 'Invoice date', {
                    type: 'date',
                    required: true,
                  })}

                  <div className={s.field}>
                    <label htmlFor="invoice-carrier">
                      Courier<span className={s.required}> *</span>
                    </label>
                    <select
                      id="invoice-carrier"
                      value={invoiceData.carrier || ''}
                      required
                      onChange={(event) =>
                        updateInvoiceData({ carrier: event.target.value })
                      }
                    >
                      <option value="">Select courier…</option>
                      {CARRIER_LIST.map((carrier) => (
                        <option key={carrier.id} value={carrier.id}>
                          {carrier.label}
                        </option>
                      ))}
                    </select>
                    <span className={s.fieldHint}>
                      Letters and declarations are addressed to this courier.
                    </span>
                  </div>

                  <InputField
                    id="invoice-currency"
                    label="Currency code"
                    value={invoiceData.currencyCode}
                    onChange={(value) => {
                      const code = value.toUpperCase();
                      updateInvoiceData({
                        currencyCode: code,
                        currencyName: currencyName(code),
                      });
                    }}
                    maxLength={3}
                    placeholder="USD"
                    list="invoice-currency-list"
                    hint="Suggested from the destination country; used for amount in words."
                  />
                  <datalist id="invoice-currency-list">
                    {Object.keys(CURRENCIES).map((code) => (
                      <option key={code} value={code}>
                        {CURRENCIES[code].name}
                      </option>
                    ))}
                  </datalist>
                  {invoiceData.carrier === 'other' &&
                    rootField('carrierName', 'Courier company name', {
                      required: true,
                      wide: true,
                      placeholder: 'As it should appear on letters',
                    })}
                </div>

                <div className={s.invoiceReferences}>
                  <h3>References and declaration</h3>
                  <div className={s.gridTwo}>
                  {rootField(
                    'buyersOrderNo',
                    "Buyer's order number",
                    {
                      placeholder: 'Order reference',
                    }
                  )}

                  {rootField('otherRef', 'Other reference', {
                    placeholder: 'Optional reference',
                  })}

                  {rootField(
                    'buyerIfOther',
                    'Buyer (if other than consignee)',
                    {
                      multiline: true,
                      rows: 2,
                      placeholder: 'Leave blank if same as consignee',
                    }
                  )}

                  {rootField('declaration', 'Invoice declaration', {
                    wide: true,
                    multiline: true,
                    rows: 3,
                    placeholder: 'Printed in the DECLARATION box of the invoice',
                    hint: 'Saved with the exporter profile and reused on the next invoice.',
                  })}
                  </div>
                </div>
              </FormSection>
  );
}
