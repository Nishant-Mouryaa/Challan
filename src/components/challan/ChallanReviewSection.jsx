import React from 'react';


import workspace from "../../styles/challanWorkspace.module.css";





import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanReviewSection({
  challanData,
  goToStep,
}) {
  return (
<fieldset className={`${documentStyles.card} ${sectionStyles.card}`}>
                <ChallanSectionHeading number="05" title="Review and save" description="Check the shipment details before saving." />
                <div className={documentStyles.cardBody}>
                <div className={workspace.reviewGrid}>
                  <div className={workspace.reviewBlock}>
                    <div className={workspace.reviewHead}>
                      <h4>Sender</h4>
                      <button type="button" className={workspace.linkButton} onClick={() => goToStep(0)}>Edit</button>
                    </div>
                    <p><strong>{challanData.senderDetails.company || '—'}</strong></p>
                    <p>{[challanData.senderDetails.address, challanData.senderDetails.city, challanData.senderDetails.pin].filter(Boolean).join(', ') || '—'}</p>
                  </div>
                  <div className={workspace.reviewBlock}>
                    <div className={workspace.reviewHead}>
                      <h4>Recipient</h4>
                      <button type="button" className={workspace.linkButton} onClick={() => goToStep(1)}>Edit</button>
                    </div>
                    <p><strong>{challanData.receiverDetails.name || '—'}</strong></p>
                    <p>{[challanData.receiverDetails.address, challanData.receiverDetails.city, challanData.receiverDetails.state, challanData.receiverDetails.pin].filter(Boolean).join(', ') || '—'}</p>
                    {challanData.receiverDetails.contactNo && <p>{challanData.receiverDetails.contactNo}</p>}
                  </div>
                </div>
                <div className={workspace.reviewBlock}>
                  <div className={workspace.reviewHead}>
                    <h4>Items ({challanData.items.length})</h4>
                    <button type="button" className={workspace.linkButton} onClick={() => goToStep(2)}>Edit</button>
                  </div>
                  <ul className={workspace.reviewItems}>
                    {challanData.items.map((row, index) => (
                      <li key={index}>
                        <span>{row.description || '—'}</span>
                        <span>{row.quantity} × ₹{Number(row.price || 0).toLocaleString('en-IN')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              </fieldset>
  );
}
