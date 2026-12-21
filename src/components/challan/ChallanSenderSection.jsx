import React from 'react';



import SenderSelector from "../SenderSelector";




import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanSenderSection({
  challanData,
  updateSenderDetails,
  handleSenderSelect,
}) {
  return (
<fieldset id="sender-details" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="02" title="Sender details" description="Select a saved sender or enter a new address." />
                <div className={documentStyles.cardBody}>
        <SenderSelector
          documentLayout
          senderId={challanData.senderId}
          senderDetails={challanData.senderDetails}
          onSenderSelect={handleSenderSelect}
          onSenderDetailsChange={updateSenderDetails}
        />
      </div>
              </fieldset>
  );
}
