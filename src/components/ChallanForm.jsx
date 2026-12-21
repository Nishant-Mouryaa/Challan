import React, { useState } from 'react';
import Link from 'next/link';
import styles from '../styles/form.module.css';
import workspace from '../styles/challanWorkspace.module.css';
import SenderSelector from './SenderSelector';
import ClientSelector from './ClientSelector';
import ItemsTable from './ItemsTable';
import ChallanPreview from './ChallanPreview';
import ChallanAddressScanner from './ChallanAddressScanner';
import ChallanSectionHeading from './ChallanSectionHeading';
import sectionStyles from '../styles/challanSections.module.css';
import documentStyles from '../styles/invoiceWorkspace.module.css';
import { DocumentWizardSteps } from './DocumentFormUI';
import { useChallan } from '../hooks/useChallan';
import { authenticatedFetch } from '../lib/supabaseClient';

const ChallanForm = ({ initialData = null }) => {
  const {
    challanData,
    savedId,
    hasUnsavedChanges,
    updateChallanData,
    updateSenderDetails,
    updateReceiverDetails,
    addItem,
    removeItem,
    updateItem,
    saveChallan,
    resetForm,
    getAmountInWords,
    getTotalAmount,
  } = useChallan(initialData);

  const STEPS = [
    {
      key: 'sender',
      label: 'Sender',
      hint: 'Who is sending',
      description: 'Confirm the challan date and the sender details for this shipment.',
    },
    {
      key: 'receiver',
      label: 'Recipient',
      hint: 'Delivery details',
      description: 'Choose a saved recipient or enter the delivery contact and address.',
    },
    {
      key: 'items',
      label: 'Items',
      hint: 'Goods & value',
      description: 'Add each item and verify its quantity and declared value.',
    },
    {
      key: 'review',
      label: 'Review',
      hint: 'Check & finish',
      description: 'Review the complete challan, then save or print it.',
    },
  ];
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(initialData ? STEPS.length - 1 : 0);
  const [showPreview, setShowPreview] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasScannedDraft, setHasScannedDraft] = useState(false);
  const [savedClients, setSavedClients] = useState([]);
  const [clientRefreshKey, setClientRefreshKey] = useState(0);
  const [savingClient, setSavingClient] = useState(false);
  const [clientNotice, setClientNotice] = useState({ type: '', text: '' });

  const handleSenderSelect = (sender) => {
    if (sender) {
      updateChallanData({ senderId: sender.id });
      updateSenderDetails({
        company: sender.company || '',
        careOf: sender.careOf || '',
        address: sender.address || '',
        area: sender.area || '',
        city: sender.city || '',
        pin: sender.pin || '',
        state: sender.state || '',
        contactNo: sender.contactNo || '',
        email: sender.email || '',
      });
    }
  };

  const handleClientSelect = (client) => {
    if (client) {
      updateReceiverDetails({
        clientId: client.id,
        name: client.name,
        address: client.address,
        city: client.city,
        state: client.state,
        pin: client.pin,
        contactNo: client.contactNo,
        contactPerson: client.contactPerson || '',
        email: client.email,
      });
    }
  };

  const handleReceiverInputChange = (field, value) => {
    updateReceiverDetails({
      [field]: value,
    });
  };

  const handleAddressDraft = (recipient) => {
    const current = challanData.receiverDetails;
    const hasTypedData = [
      'name', 'address', 'city', 'state', 'pin', 'contactNo', 'contactPerson', 'email',
    ].some((key) => String(current[key] || '').trim());
    if (
      hasTypedData &&
      !window.confirm('Replace the receiver details already on this form with the scanned address?')
    ) {
      return false;
    }

    updateReceiverDetails({
      clientId: null,
      name: recipient.name || '',
      contactPerson: recipient.contactPerson || '',
      address: recipient.address || '',
      city: recipient.city || '',
      state: recipient.state || '',
      pin: recipient.pin || '',
      contactNo: recipient.contactNo || '',
      email: recipient.email || '',
    });
    setHasScannedDraft(true);
    setClientNotice({ type: '', text: '' });
    document.getElementById('receiver-details')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    return true;
  };

  const handleMatchedClient = (client) => {
    handleClientSelect(client);
    setHasScannedDraft(true);
    document.getElementById('receiver-details')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const normalizeForCompare = (value) =>
    String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const handleSaveClient = async () => {
    const receiver = challanData.receiverDetails;
    const payload = {
      name: (receiver.name || '').trim(),
      address: (receiver.address || '').trim(),
      city: (receiver.city || '').trim(),
      state: (receiver.state || '').trim(),
      pin: (receiver.pin || '').trim(),
      contactNo: (receiver.contactNo || '').trim(),
      email: (receiver.email || '').trim(),
      contactPerson: (receiver.contactPerson || '').trim(),
    };

    if (!payload.name || !payload.address) {
      setClientNotice({ type: 'error', text: 'Enter at least the receiver name and address first.' });
      return;
    }
    if (payload.pin && !/^[1-9]\d{5}$/.test(payload.pin)) {
      setClientNotice({ type: 'error', text: 'PIN code must be 6 digits before saving this client.' });
      return;
    }

    const duplicate = savedClients.find((client) => {
      if (normalizeForCompare(client.name) !== normalizeForCompare(payload.name)) return false;
      if (client.pin && payload.pin) return client.pin === payload.pin;
      return normalizeForCompare(client.address) === normalizeForCompare(payload.address);
    });
    if (duplicate) {
      setClientNotice({
        type: 'error',
        text: `Already saved as "${duplicate.name}${duplicate.city ? ` - ${duplicate.city}` : ''}". Pick it from the list above.`,
      });
      return;
    }

    setSavingClient(true);
    setClientNotice({ type: '', text: '' });
    try {
      const response = await authenticatedFetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Unable to save this client. Please try again.');
      }
      setSavedClients((previous) => [...previous, data]);
      setClientRefreshKey((key) => key + 1);
      updateReceiverDetails({ clientId: data.id });
      setClientNotice({ type: 'success', text: 'Saved. Next time this recipient will be matched automatically.' });
    } catch (saveError) {
      console.error('Error saving client:', saveError);
      setClientNotice({ type: 'error', text: saveError.message || 'Unable to save this client.' });
    } finally {
      setSavingClient(false);
    }
  };

  const handleItemChange = (index, updates) => {
    updateItem(index, updates);
  };

  const getReceiverProblem = () => {
    const receiver = challanData.receiverDetails;
    if (!String(receiver.name || '').trim()) return 'Receiver name is required.';
    if (!String(receiver.address || '').trim()) return 'Receiver address is required.';
    if (!/^[1-9]\d{5}$/.test(String(receiver.pin || '').trim())) {
      return 'Enter a valid 6-digit PIN code for the receiver.';
    }
    const phoneDigits = String(receiver.contactNo || '').replace(/\D/g, '');
    if (phoneDigits && phoneDigits.length < 10) {
      return 'The receiver contact number looks incomplete.';
    }
    return '';
  };

  const getSenderProblem = () => {
    const sender = challanData.senderDetails || {};
    if (!String(sender.company || '').trim()) return 'Sender company name is required.';
    if (!String(sender.address || '').trim()) return 'Sender address is required.';
    return '';
  };

  const getItemsProblem = () => {
    const rows = challanData.items || [];
    if (!rows.length) return 'Add at least one item.';
    const bad = rows.findIndex((row) => !String(row.description || '').trim());
    if (bad !== -1) return `Item ${bad + 1} needs a description.`;
    const badQty = rows.findIndex((row) => !(Number(row.quantity) > 0));
    if (badQty !== -1) return `Item ${badQty + 1} needs a quantity of at least 1.`;
    return '';
  };

  const stepProblems = [getSenderProblem, getReceiverProblem, getItemsProblem];

  const goToStep = (target) => {
    setSuccessMessage('');
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    const problem = stepProblems[step]?.() || '';
    if (problem) {
      setSuccessMessage(`Error: ${problem}`);
      return;
    }
    const next = Math.min(step + 1, STEPS.length - 1);
    setMaxStep((m) => Math.max(m, next));
    goToStep(next);
  };

  const handleStepClick = (target) => {
    if (target <= maxStep) goToStep(target);
  };

  const handleSave = async () => {
    // The "required" attributes do nothing here because the fields are not inside a <form>,
    // so check the receiver details before saving.
    for (let i = 0; i < stepProblems.length; i += 1) {
      const problem = stepProblems[i]();
      if (problem) {
        setStep(i);
        setSuccessMessage(`Error: ${problem}`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    setLoading(true);
    try {
      const saved = await saveChallan();
      if (saved) {
        setSuccessMessage(
          saved.wasUpdate ? 'Challan updated successfully!' : 'Challan saved successfully!'
        );
      }
    } catch (error) {
      console.error('Error saving challan:', error);
      setSuccessMessage(error.message || 'Error saving challan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartNew = () => {
    resetForm();
    setStep(0);
    setMaxStep(0);
    setHasScannedDraft(false);
    setSuccessMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetClick = () => {
    if (window.confirm(initialData ? 'Discard your changes and go back to the saved challan?' : 'Clear everything and start a new challan?')) {
      handleStartNew();
      if (initialData) setMaxStep(STEPS.length - 1);
    }
  };

  const isSaved = Boolean(savedId);

  return (
    <div className={documentStyles.page}>
      <header className={documentStyles.pageHeader}>
        <div>
          <div className={documentStyles.eyebrow}>DOMESTIC SHIPPING</div>
          <div className={workspace.titleRow}>
            <h1>
              {initialData ? 'Edit delivery challan' : 'Create delivery challan'}
            </h1>
            <span
              className={`${workspace.formStatus} ${
                isSaved
                  ? hasUnsavedChanges
                    ? workspace.statusDirty
                    : workspace.statusSaved
                  : workspace.statusDraft
              }`}
            >
              <span className={workspace.statusDot} />
              {isSaved
                ? hasUnsavedChanges
                  ? 'Unsaved changes'
                  : 'Saved'
                : 'New draft'}
            </span>
          </div>
          <p>Prepare, review, and manage delivery challan details.</p>
        </div>
        <Link
          href="/view-challans"
          className={`${documentStyles.button} ${documentStyles.secondaryButton}`}
        >
          View all challans
        </Link>
      </header>

      {successMessage && (
        <div
          className={
            successMessage.includes('Error')
              ? workspace.errorAlert
              : workspace.successAlert
          }
          role={successMessage.includes('Error') ? 'alert' : 'status'}
        >
          {successMessage}
        </div>
      )}

      <div className={documentStyles.workspace}>
        <div className={workspace.formColumn}>
          <DocumentWizardSteps
            steps={STEPS.map((item, index) => ({ ...item, disabled: index > maxStep }))}
            activeStep={step}
            onStepChange={handleStepClick}
            label="Challan steps"
          />

          <div className={documentStyles.formFields}>
            {step === 0 && (
              <>
      {/* Challan Details */}
      <fieldset id="challan-details" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="01" title="Challan details" description="Document reference and issue date." />
                <div className={documentStyles.cardBody}>
        <div className={documentStyles.gridTwo}>
          <div className={documentStyles.field}>
            <label>Challan Number</label>
            <input
              type="text"
              value={challanData.challanNo}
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

      {/* Sender Details - Now Editable and Selectable */}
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

              </>
            )}
            {step === 1 && (
              <>
      {/* Receiver Details */}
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

              </>
            )}
            {step === 2 && (
              <>
      {/* Items */}
      <fieldset id="challan-items" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="04" title="Goods and items" description="Enter quantities and declared values for each item." />
                <div className={documentStyles.cardBody}>
        <ItemsTable
          items={challanData.items}
          onItemChange={handleItemChange}
          onAddItem={addItem}
          onRemoveItem={removeItem}
        />
      </div>
              </fieldset>

      {/* Total Section */}
      <div className={`${styles.totalSection} ${workspace.totalSection}`}>
        <div className={styles.totalLabel}>Total Value</div>
        <div className={styles.totalAmount}>
          ₹{getTotalAmount().toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </div>
        <div className={styles.amountInWords}>
          ({getAmountInWords()} ONLY)
        </div>
        <div className={styles.disclaimerText}>
          This value for custom / Courier Purpose Only
        </div>
      </div>

              </>
            )}
            {step === 3 && (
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
            )}

            <div className={documentStyles.wizardActions}>
              <button type="button" className={[documentStyles.button, documentStyles.secondaryButton].join(" ")} disabled={step === 0 || loading} onClick={() => goToStep(step - 1)}>Previous</button>
              <span>Step {step + 1} of {STEPS.length}</span>
              {step < STEPS.length - 1 && (
                <button type="button" className={[documentStyles.button, documentStyles.primaryButton].join(" ")} onClick={handleNext}>Next: {STEPS[step + 1].label}</button>
              )}
            </div>
          </div>
        </div>

        <aside className={documentStyles.summaryColumn} aria-label="Challan summary">
          <div className={documentStyles.summaryCard}>
          <div className={documentStyles.summaryHeader}>
            <h2>Challan summary</h2>
            <span className={documentStyles.badge}>{isSaved ? 'Saved challan' : 'Current form'}</span>
          </div>

          <dl className={documentStyles.summaryList}>
            <div>
              <dt>Challan number</dt>
              <dd>{challanData.challanNo || '—'}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{challanData.date || '—'}</dd>
            </div>
            <div>
              <dt>Recipient</dt>
              <dd>{challanData.receiverDetails.name || 'Not selected'}</dd>
            </div>
            <div>
              <dt>Line items</dt>
              <dd>{challanData.items.length}</dd>
            </div>
          </dl>

          <div className={documentStyles.totalBlock}>
            <span>Total value</span>
            <strong>
              ₹{getTotalAmount().toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>
          </div>
          <div className={documentStyles.summaryActions}>
            {step === 3 && (
              <>
                <button type="button" className={[documentStyles.button, documentStyles.primaryButton].join(" ")} onClick={handleSave} disabled={loading || (isSaved && !hasUnsavedChanges)} title={isSaved && !hasUnsavedChanges ? "Make a change to this challan before updating." : undefined}>
                  {loading ? "Saving..." : isSaved ? "Update Challan" : "Save Challan"}
                </button>
                <button type="button" className={[documentStyles.button, documentStyles.secondaryButton].join(" ")} onClick={() => setShowPreview(true)} disabled={loading || !challanData.receiverDetails.name}>Preview &amp; Print</button>
                {isSaved && !initialData && <button type="button" onClick={handleStartNew} className={documentStyles.resetButton} disabled={loading}>+ New challan</button>}
              </>
            )}
            <button type="button" onClick={handleResetClick} className={documentStyles.resetButton} disabled={loading}>{initialData ? "Discard changes" : "Reset form"}</button>
          </div>
          <p className={documentStyles.summaryHint}>
            This value is for customs / courier purposes only.
          </p>
          </div>
        </aside>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <ChallanPreview
          challanData={challanData}
          senderData={challanData.senderDetails}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
};

export default ChallanForm;
