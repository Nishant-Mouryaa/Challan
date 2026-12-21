import React from 'react';


import workspace from "../../styles/challanWorkspace.module.css";

import ClientSelector from "../ClientSelector";


import ChallanAddressScanner from "../ChallanAddressScanner";
import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanRecipientSection({
  initialData,
  challanData,
  hasScannedDraft,
  savedClients,
  setSavedClients,
  clientRefreshKey,
  savingClient,
  clientNotice,
  handleClientSelect,
  handleReceiverInputChange,
  handleAddressDraft,
  handleMatchedClient,
  handleSaveClient,
}) {
  return (
<fieldset id="receiver-details" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="03" title="Recipient details" description="Add the delivery address and contact information." />
                <div className={documentStyles.cardBody}>
        {!initialData && (
          <ChallanAddressScanner
            clients={savedClients}
            onDraftReady={handleAddressDraft}
            onClientMatch={handleMatchedClient}
          />
        )}
        {hasScannedDraft && (
          <p className={workspace.addressReviewNote} role="status">
            Scanned challan draft — review and edit the recipient fields below.
            This draft is not saved until you choose Save Challan.
          </p>
        )}
        <ClientSelector
          onSelect={handleClientSelect}
          selectedClientId={challanData.receiverDetails.clientId}
          onClientsLoaded={setSavedClients}
          refreshKey={clientRefreshKey}
        />

        <div className={documentStyles.gridTwo}>
          <div className={documentStyles.field}>
            <label>Receiver Name *</label>
            <input
              type="text"
              value={challanData.receiverDetails.name}
              onChange={(e) => handleReceiverInputChange('name', e.target.value)}
              placeholder="Full Name"
              required
            />
          </div>
          <div className={documentStyles.field}>
            <label>Contact Number</label>
            <input
              type="tel"
              value={challanData.receiverDetails.contactNo}
              onChange={(e) => handleReceiverInputChange('contactNo', e.target.value)}
              placeholder="10-digit mobile number"
            />
          </div>
        </div>
        <div className={documentStyles.field}>
          <label>Contact Person</label>
          <input
            type="text"
            value={challanData.receiverDetails.contactPerson || ''}
            onChange={(e) => handleReceiverInputChange('contactPerson', e.target.value)}
            placeholder="Person to ask for at delivery (optional)"
          />
        </div>


        <div className={documentStyles.field}>
          <label>Address *</label>
          <textarea
            value={challanData.receiverDetails.address}
            onChange={(e) => handleReceiverInputChange('address', e.target.value)}
            placeholder="Complete Address"
            required
            style={{ minHeight: '80px' }}
          />
        </div>

        <div className={documentStyles.gridTwo}>
          <div className={documentStyles.field}>
            <label>City</label>
            <input
              type="text"
              value={challanData.receiverDetails.city}
              onChange={(e) => handleReceiverInputChange('city', e.target.value)}
              placeholder="City"
            />
          </div>
          <div className={documentStyles.field}>
            <label>State</label>
            <input
              type="text"
              value={challanData.receiverDetails.state}
              onChange={(e) => handleReceiverInputChange('state', e.target.value)}
              placeholder="State"
            />
          </div>
          <div className={documentStyles.field}>
            <label>PIN Code *</label>
            <input
              type="text"
              value={challanData.receiverDetails.pin}
              onChange={(e) => handleReceiverInputChange('pin', e.target.value)}
              placeholder="6-digit PIN"
              inputMode="numeric"
              maxLength={6}
              required
            />
          </div>
        </div>

        <div className={documentStyles.field}>
          <label>Email</label>
          <input
            type="email"
            value={challanData.receiverDetails.email}
            onChange={(e) => handleReceiverInputChange('email', e.target.value)}
            placeholder="Email Address"
          />
        </div>

        {!challanData.receiverDetails.clientId && (
          <div className={workspace.saveClientBox}>
            <button
              type="button"
              className={`${workspace.button} ${workspace.secondaryButton}`}
              onClick={handleSaveClient}
              disabled={
                savingClient ||
                !challanData.receiverDetails.name ||
                !challanData.receiverDetails.address
              }
            >
              {savingClient ? 'Saving client…' : 'Save as client for next time'}
            </button>
          </div>
        )}
        {clientNotice.text && (
          <p
            className={
              clientNotice.type === 'error'
                ? workspace.addressScanError
                : workspace.addressScanSuccess
            }
            role={clientNotice.type === 'error' ? 'alert' : 'status'}
          >
            {clientNotice.text}
          </p>
        )}
      </div>
              </fieldset>
  );
}
