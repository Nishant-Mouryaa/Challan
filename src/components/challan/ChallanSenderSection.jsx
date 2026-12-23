import React from 'react';



import SenderSelector from "../SenderSelector";
import { useState } from 'react';
import PreviousChallanSenders from './PreviousChallanSenders';




import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanSenderSection({
  challanData,
  updateSenderDetails,
  handleSenderSelect,
}) {
  const [selectorVersion, setSelectorVersion] = useState(0);
  const selectPrevious = (details) => {
    const current = challanData.senderDetails || {};
    const differs = Object.keys(details).some((field) =>
      String(current[field] ?? '').trim() !== String(details[field] ?? '').trim()
    );
    if (differs && Object.values(current).some((value) => String(value ?? '').trim()) &&
        !window.confirm('Replace the current sender details with this previous sender?')) return;
    handleSenderSelect({ ...details, id: null });
    setSelectorVersion((version) => version + 1);
  };
  return (
<fieldset id="sender-details" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="02" title="Sender details" description="Select a saved sender or enter a new address." />
                <div className={documentStyles.cardBody}>
        <PreviousChallanSenders onSelect={selectPrevious} />
        <SenderSelector
          key={selectorVersion}
          documentLayout
          matchByDetails={false}
          senderId={challanData.senderId}
          senderDetails={challanData.senderDetails}
          onSenderSelect={handleSenderSelect}
          onSenderDetailsChange={updateSenderDetails}
        />
      </div>
              </fieldset>
  );
}
