import React from 'react';


import s from "../../styles/invoiceWorkspace.module.css";






import InternationalPartySelectors from "../InternationalPartySelectors";





import {
  INTERNATIONAL_EXPORTER_PROFILE_FIELDS,
  PROFILE_FIELDS_WITH_OWN_INPUT,
} from "../../data/internationalExporterProfile.mjs";


import { InputField, FormSection } from "./formFields";


export default function SenderDetailsSection({
  invoiceData,
  updateInvoiceData,
  updateConsignorDetails,
  updateConsigneeDetails,
  step,
  profileSaving,
  profileNotice,
  rememberProfile,
  setRememberProfile,
  consignor,
  idType,
  saveExporterProfile,
  rootField,
  senderField,
}) {
  return (
<FormSection
                id="sender-details"
                number="02"
                activeStep={step}
                title="Sender / consignor"
                description="Business identity and collection address."
              >
                <div className={s.partySelector}>
                  <InternationalPartySelectors
                    invoiceData={invoiceData}
                    updateInvoiceData={updateInvoiceData}
                    updateConsignorDetails={
                      updateConsignorDetails
                    }
                    updateConsigneeDetails={
                      updateConsigneeDetails
                    }
                    showSender
                  />
                </div>

                <div className={s.gridTwo}>
                  {senderField('company', 'Company / shipper name', {
                    wide: true,
                    placeholder: 'Registered company or shipper name',
                  })}

                  {senderField('address', 'Address line 1', {
                    wide: true,
                    placeholder: 'Street address',
                  })}

                  {senderField('building', 'Building name')}
                  {senderField('area', 'Area / locality')}
                  {senderField('city', 'City')}
                  {senderField('pin', 'PIN code', { maxLength: 10 })}

                  {senderField('phone', 'Phone number', {
                    type: 'tel',
                  })}

                  <fieldset className={s.choiceField}>
                    <legend>ID proof type</legend>

                    <div className={s.segmentedControl}>
                      {[
                        ['gstin', 'GSTIN'],
                        ['aadhaar', 'Aadhaar'],
                      ].map(([value, label]) => (
                        <label
                          key={value}
                          className={
                            idType === value
                              ? s.segmentSelected
                              : ''
                          }
                        >
                          <input
                            type="radio"
                            name="consignorIdType"
                            value={value}
                            checked={idType === value}
                            onChange={() =>
                              updateConsignorDetails({
                                idType: value,
                              })
                            }
                          />

                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <InputField
                    id="sender-identification"
                    label={
                      idType === 'gstin'
                        ? 'GSTIN'
                        : 'Aadhaar number'
                    }
                    value={
                      idType === 'gstin'
                        ? consignor.gstin
                        : consignor.aadhaar
                    }
                    onChange={(value) =>
                      updateConsignorDetails({
                        [idType === 'gstin'
                          ? 'gstin'
                          : 'aadhaar']: value,
                      })
                    }
                    maxLength={idType === 'gstin' ? 15 : 14}
                    placeholder={
                      idType === 'gstin'
                        ? 'Enter GSTIN'
                        : '1234 5678 9012'
                    }
                  />
                </div>

                <div>
                  <h3>Reusable exporter details</h3>
                  <p className={s.fieldHint}>
                    Enter these once. They prefill the invoice, packing list,
                    SLI and every other supporting document, and are saved
                    for this sender so the next invoice starts filled in.
                  </p>
                  <div className={s.gridTwo}>
                    {INTERNATIONAL_EXPORTER_PROFILE_FIELDS.filter(
                      ([field]) => !PROFILE_FIELDS_WITH_OWN_INPUT.includes(field)
                    ).map(
                      ([field, label]) =>
                        field === 'gstin'
                          ? senderField(field, label, {
                              maxLength: 15,
                              autoComplete: 'off',
                            })
                          : rootField(field, label, {
                              type:
                                field === 'exporterEmail'
                                  ? 'email'
                                  : field.toLowerCase().includes('mobile')
                                    ? 'tel'
                                    : 'text',
                              maxLength: 160,
                              autoComplete: 'off',
                            })
                    )}
                  </div>
                  <label className={s.fieldHint} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', margin: '0.75rem 0' }}>
                    <input
                      type="checkbox"
                      checked={rememberProfile}
                      onChange={(event) => setRememberProfile(event.target.checked)}
                      disabled={!invoiceData.senderId}
                    />
                    Remember these details for this sender every time I save an invoice
                  </label>
                  <button
                    type="button"
                    className={`${s.button} ${s.primaryButton}`}
                    onClick={() => saveExporterProfile()}
                    disabled={profileSaving || !invoiceData.senderId}
                  >
                    {profileSaving ? 'Saving exporter profile…' : 'Save exporter profile'}
                  </button>
                  {profileNotice && (
                    <p className={s.fieldHint} role="status">
                      {profileNotice}
                    </p>
                  )}
                </div>
              </FormSection>
  );
}
