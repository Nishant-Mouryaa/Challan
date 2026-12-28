import React from 'react';








import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanDetailsSection({
  challanData,
  updateChallanData,
}) {
  return (
<fieldset id="challan-details" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="01" title="Challan details" description="Document reference and issue date." />
                <div className={documentStyles.cardBody}>
        <div className={documentStyles.gridTwo}>
          <div className={documentStyles.field}>
            <label>Challan Number</label>
            <input
              type="text"
              value={challanData.challanNo || 'Assigned when saved'}
              disabled
              readOnly
            />
          </div>
          <div className={documentStyles.field}>
            <label>Date</label>
            <input
              type="date"
              value={challanData.date}
              onChange={(e) => updateChallanData({ date: e.target.value })}
            />
          </div>
        </div>
      </div>
              </fieldset>
  );
}
