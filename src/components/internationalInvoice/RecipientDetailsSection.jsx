import React from 'react';


import s from "../../styles/invoiceWorkspace.module.css";






import InternationalPartySelectors from "../InternationalPartySelectors";








import { FormSection } from "./formFields";


export default function RecipientDetailsSection({
  invoiceData,
  updateInvoiceData,
  updateConsignorDetails,
  updateConsigneeDetails,
  step,
  receiverField,
}) {
  return (
<FormSection
                id="receiver-details"
                number="03"
                activeStep={step}
                title="Recipient / consignee"
                description="Delivery contact and destination address."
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
                    showReceiver
                  />
                </div>

                <div className={s.gridTwo}>
                  {receiverField('name', 'Recipient name', {
                    required: true,
                    placeholder: 'Full name',
                  })}

                  {receiverField('company', 'Company', {
                    placeholder: 'Optional company name',
                  })}

                  {receiverField('address', 'Delivery address', {
                    required: true,
                    multiline: true,
                    wide: true,
                    placeholder: 'Full delivery address',
                  })}

                  {receiverField('city', 'City', {
                    required: true,
                  })}

                  {receiverField('pin', 'ZIP / postal code', {
                    maxLength: 12,
                  })}

                  {receiverField('country', 'Country', {
                    required: true,
                  })}

                  {receiverField('phone', 'Phone number', {
                    type: 'tel',
                    placeholder: 'Include country code',
                  })}

                  {receiverField('email', 'Email', {
                    type: 'email',
                    placeholder: 'Optional',
                  })}
                </div>
              </FormSection>
  );
}
