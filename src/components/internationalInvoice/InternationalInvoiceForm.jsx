import InvoiceDetailsSection from "./InvoiceDetailsSection";
import SenderDetailsSection from "./SenderDetailsSection";
import RecipientDetailsSection from "./RecipientDetailsSection";
import ShippingDetailsSection from "./ShippingDetailsSection";
import InvoiceItemsSection from "./InvoiceItemsSection";
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import s from "../../styles/invoiceWorkspace.module.css";
import { DocumentWizardSteps } from "../DocumentFormUI";

import InternationalInvoicePreview from "../InternationalInvoicePreview";
import ExportDocumentsModal from "../ExportDocumentsModal";
import InvoiceModeSelector from "../InvoiceModeSelector";
import ModeDetails from "../ModeDetails";


import { useInternationalInvoice } from "../../hooks/useInternationalInvoice";
import { SHIPPING_ADDRESS_FIELDS } from '../../utils/invoiceShippingDefaults.mjs';
import { getMode } from "../../data/invoiceModes";
import { authenticatedFetch } from "../../lib/supabaseClient";
import { getInternationalInvoiceValidationError } from "../../lib/internationalInvoiceValidation";
import { INTERNATIONAL_EXPORTER_PROFILE_FIELDS } from "../../data/internationalExporterProfile.mjs";
import { CARRIER_LIST } from "../../data/carriers";
import { currencyForCountry, currencyName, formatMoney } from "../../data/currencies";
import { InputField } from "./formFields";
import { SECTION_LINKS, validationStep, NUMBER_MODE_KEY, readNumberMode, cloneFromInvoice } from "./formSettings";

const InternationalInvoiceForm = ({ invoiceId = null, cloneFromId = null }) => {
  const router = useRouter();

  const {
    invoiceData,
    updateInvoiceData,
    updateConsignorDetails,
    updateConsigneeDetails,
    updateShippingField,
    addItem,
    removeItem,
    updateItem,
    addBox,
    updateBox,
    removeBox,
    setVolDivisor,
    applyMode,
    updateModeDetails,
    saveInvoice,
    resetForm,
    getTotalAmount,
    getAmountInWords,
  } = useInternationalInvoice();

  const formRef = useRef(null);
  const savingRef = useRef(false);
  const invalidFieldRef = useRef(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const field = invalidFieldRef.current;
    if (!field) return;
    invalidFieldRef.current = null;
    field.focus();
    field.reportValidity();
  }, [step]);

  const goToStep = (nextStep) => {
    setStep(nextStep);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const [showPreview, setShowPreview] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [loading, setLoading] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(
    Boolean(invoiceId || cloneFromId)
  );
  const [numberMode, setNumberMode] = useState(readNumberMode);
  const [numberRefresh, setNumberRefresh] = useState(0);
  const [numberNotice, setNumberNotice] = useState('');
  const [savedInvoiceId, setSavedInvoiceId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [rememberProfile, setRememberProfile] = useState(true);

  const isEditing = Boolean(invoiceId);
  const activeInvoiceId = invoiceId || savedInvoiceId;
  const hasSavedInvoice = Boolean(activeInvoiceId);

  useEffect(() => {
    if (!invoiceId) return undefined;

    let cancelled = false;

    async function loadInvoice() {
      setInvoiceLoading(true);
      setLoadError('');

      try {
        const response = await authenticatedFetch(
          `/api/international-invoices/${encodeURIComponent(invoiceId)}`
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || 'Could not load this invoice.'
          );
        }

        if (!data || typeof data !== 'object') {
          throw new Error(
            'The server returned an unexpected invoice format.'
          );
        }

        if (!cancelled) {
          updateInvoiceData(data);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error fetching invoice:', error);
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load this invoice.'
          );
        }
      } finally {
        if (!cancelled) {
          setInvoiceLoading(false);
        }
      }
    }

    loadInvoice();

    return () => {
      cancelled = true;
    };
  }, [invoiceId, updateInvoiceData]);

  const mode = getMode(invoiceData.mode);

  const chooseNumberMode = (value) => {
    setNumberMode(value);
    setNumberNotice('');
    try {
      window.localStorage.setItem(NUMBER_MODE_KEY, value);
    } catch {
      // the choice just won't be remembered
    }
  };

  // automatic mode: fill in the next free number on a new invoice
  useEffect(() => {
    if (isEditing || savedInvoiceId || numberMode !== 'auto') return undefined;

    let cancelled = false;

    (async () => {
      try {
        const response = await authenticatedFetch(
          '/api/international-invoices/next-number'
        );
        const result = await response.json();
        if (!response.ok || !result.number) throw new Error();
        if (!cancelled) {
          updateInvoiceData({ invoiceNo: result.number });
          setNumberNotice('');
        }
      } catch {
        if (!cancelled) {
          setNumberNotice(
            'Could not get the next number. Switched to manual entry.'
          );
          setNumberMode('manual');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isEditing, savedInvoiceId, numberMode, numberRefresh, updateInvoiceData]);

  // manual numbers: warn straight away if the number is already used
  const checkNumber = async () => {
    const wanted = String(invoiceData.invoiceNo || '').trim();
    if (!wanted || numberMode !== 'manual') return;

    try {
      const query = new URLSearchParams({ check: wanted });
      if (activeInvoiceId) query.set('excludeId', activeInvoiceId);
      const response = await authenticatedFetch(
        `/api/international-invoices/next-number?${query}`
      );
      const result = await response.json();
      if (response.ok) {
        setNumberNotice(
          result.taken
            ? `Invoice number ${wanted} is already used.`
            : ''
        );
      }
    } catch {
      // the server checks again when you save
    }
  };

  // start a new invoice from an existing one
  useEffect(() => {
    if (!cloneFromId) return undefined;

    let cancelled = false;

    (async () => {
      try {
        const response = await authenticatedFetch(
          `/api/international-invoices/${encodeURIComponent(cloneFromId)}`
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load the invoice.');
        if (!cancelled) {
          updateInvoiceData(cloneFromInvoice(data));
          setMessage({
            type: 'success',
            text: `Copied from invoice ${data.invoiceNo || ''}. Check the details, then save.`,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setMessage({
            type: 'error',
            text:
              error instanceof Error
                ? error.message
                : 'Could not copy that invoice.',
          });
        }
      } finally {
        if (!cancelled) setInvoiceLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cloneFromId, updateInvoiceData]);

  const destinationCountry = (invoiceData.consigneeDetails || {}).country;
  const suggestedCurrency = currencyForCountry(destinationCountry);
  const hasCurrency = Boolean(invoiceData.currencyCode);

  useEffect(() => {
    if (suggestedCurrency && !hasCurrency) {
      updateInvoiceData({
        currencyCode: suggestedCurrency,
        currencyName: currencyName(suggestedCurrency),
      });
    }
  }, [suggestedCurrency, hasCurrency, updateInvoiceData]);

  const consignor = invoiceData.consignorDetails || {};
  const consignee = invoiceData.consigneeDetails || {};

  const items = invoiceData.items || [];
  const boxes = invoiceData.boxes || [];
  const hasBoxList = boxes.length > 0;

  const calculatedTotal = Number(getTotalAmount());
  const total = Number.isFinite(calculatedTotal)
    ? calculatedTotal
    : 0;

  const amountInWords = String(
    getAmountInWords(total) || ''
  ).toUpperCase();

  const currency = invoiceData.currencyCode || '—';

  const idType = consignor.idType || 'gstin';

  const previewValidationError =
    getInternationalInvoiceValidationError(invoiceData);
  const canPreview = !previewValidationError;

  const updateRoot = (key) => (value) => {
    if (Object.prototype.hasOwnProperty.call(SHIPPING_ADDRESS_FIELDS, key)) {
      updateShippingField(key, value);
    } else {
      updateInvoiceData({ [key]: value });
    }
  };

  const updateSender = (key) => (value) =>
    updateConsignorDetails({ [key]: value });

  const updateReceiver = (key) => (value) =>
    updateConsigneeDetails({ [key]: value });

  const saveExporterProfile = async ({ silent = false } = {}) => {
    if (!invoiceData.senderId) {
      if (!silent) {
        setProfileNotice('Select a saved sender before saving an exporter profile.');
      }
      return;
    }

    setProfileSaving(true);
    if (!silent) setProfileNotice('');

    try {
      const profile = Object.fromEntries(
        INTERNATIONAL_EXPORTER_PROFILE_FIELDS.map(([field]) => [
          field,
          String(field === 'gstin' ? consignor.gstin || '' : invoiceData[field] || ''),
        ])
      );
      const response = await authenticatedFetch(
        `/api/exporter-profile?senderId=${encodeURIComponent(
          invoiceData.senderId
        )}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile }),
        }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Unable to save the exporter profile.');
      }

      const { gstin, ...profileFields } = result.profile;
      updateInvoiceData(profileFields);
      updateConsignorDetails({ gstin: gstin || '' });
      setProfileNotice(
        silent
          ? 'Exporter profile updated for next time.'
          : 'Exporter profile saved for this sender.'
      );
    } catch (error) {
      console.error('Unable to save exporter profile:', error);
      setProfileNotice(
        error instanceof Error
          ? error.message
          : 'Unable to save the exporter profile.'
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const applySupportingDocuments = async (supportingDocuments) => {
    const updatedInvoice = { ...invoiceData, supportingDocuments };

    if (activeInvoiceId) {
      const response = await authenticatedFetch(
        `/api/international-invoices/${encodeURIComponent(activeInvoiceId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedInvoice),
        }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Unable to save supporting documents.');
      }
    }

    updateInvoiceData({ supportingDocuments });
    return { persisted: Boolean(activeInvoiceId) };
  };

  const rootField = (key, label, options = {}) => (
    <InputField
      key={key}
      id={`invoice-${key}`}
      label={label}
      value={invoiceData[key]}
      onChange={updateRoot(key)}
      {...options}
    />
  );

  const senderField = (key, label, options = {}) => (
    <InputField
      key={key}
      id={`sender-${key}`}
      label={label}
      value={consignor[key]}
      onChange={updateSender(key)}
      {...options}
    />
  );

  const receiverField = (key, label, options = {}) => (
    <InputField
      key={key}
      id={`receiver-${key}`}
      label={label}
      value={consignee[key]}
      onChange={updateReceiver(key)}
      {...options}
    />
  );

  const handleSave = async (event) => {
    event.preventDefault();

    if (savingRef.current) return;

    if (!String(invoiceData.invoiceNo || '').trim()) {
      setStep(0);
      setMessage({
        type: 'error',
        text:
          numberMode === 'auto' && !isEditing
            ? 'The automatic invoice number is not ready yet. Wait a moment, or switch to manual and type one.'
            : 'Enter an invoice number.',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const invalidField = Array.from(
      formRef.current?.querySelectorAll('input, select, textarea') || []
    ).find((field) => field.willValidate && !field.validity.valid);
    if (invalidField) {
      const fieldStep = Number(invalidField.closest('[data-invoice-step]')?.dataset.invoiceStep ?? step);
      if (fieldStep === step) {
        invalidField.reportValidity();
      } else {
        invalidFieldRef.current = invalidField;
        goToStep(fieldStep);
      }
      return;
    }
    if (!formRef.current?.reportValidity()) return;

    const validationError =
      getInternationalInvoiceValidationError(invoiceData);
    if (validationError) {
      setStep(validationStep(validationError));
      setMessage({ type: 'error', text: validationError });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    savingRef.current = true;
    setLoading(true);
    setMessage(null);

    try {
      if (activeInvoiceId) {
        const response = await authenticatedFetch(
          `/api/international-invoices/${encodeURIComponent(activeInvoiceId)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(invoiceData),
          }
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || 'Could not update the invoice.'
          );
        }

        if (rememberProfile) await saveExporterProfile({ silent: true });

        setMessage({
          type: 'success',
          text: isEditing
            ? 'Invoice updated successfully. Returning to all invoices…'
            : 'Invoice updated successfully. Further saves will update this invoice.',
        });

        if (isEditing) {
          window.setTimeout(() => {
            router.push('/view-international-invoices');
          }, 1500);
        }
      } else {
        const savedInvoice = await saveInvoice();

        if (!savedInvoice?.id) {
          throw new Error(
            'The invoice was saved, but its ID was not returned. Open it from all invoices before making more changes.'
          );
        }

        setSavedInvoiceId(savedInvoice.id);
        if (rememberProfile) await saveExporterProfile({ silent: true });

        setMessage({
          type: 'success',
          text:
            'Invoice saved. Further saves will update this invoice; use Reset form to start another.',
        });
      }
    } catch (error) {
      console.error('Error saving invoice:', error);

      const taken =
        error instanceof Error && /already used/i.test(error.message);
      if (taken && numberMode === 'auto' && !isEditing) {
        setNumberRefresh((n) => n + 1);
        setMessage({
          type: 'error',
          text: 'That number was just taken by another invoice. A new number is filled in. Press Save again.',
        });
        return;
      }

      setMessage({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Could not save the invoice. Please try again.',
      });
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (
      !window.confirm(
        savedInvoiceId
          ? 'Start a new invoice? The saved invoice will remain in your list; unsaved changes will be lost.'
          : 'Reset this form? Any changes not saved to an invoice will be lost.'
      )
    ) {
      return;
    }

    resetForm();
    setStep(0);
    setNumberRefresh((n) => n + 1);
    setSavedInvoiceId(null);
    setMessage(null);
    setShowPreview(false);
    setShowDocs(false);
  };

  if (invoiceLoading) {
    return (
      <div className={s.page}>
        <div
          className={`${s.alert} ${s.successAlert}`}
          role="status"
        >
          Loading invoice…
        </div>
      </div>
    );
  }

  if (isEditing && loadError) {
    return (
      <div className={s.page}>
        <div
          className={`${s.alert} ${s.errorAlert}`}
          role="alert"
        >
          <span>{loadError}</span>
          <Link
            href="/view-international-invoices"
            className={`${s.button} ${s.secondaryButton}`}
          >
            Back to all invoices
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={s.page}>
      {/* ================= PAGE HEADER ================= */}

      <header className={s.pageHeader}>
        <div>
          <div className={s.eyebrow}>INTERNATIONAL SHIPPING</div>

          <h1>
            {isEditing
              ? 'Edit export invoice'
              : savedInvoiceId
                ? 'Update saved invoice'
                : 'Create export invoice'}
          </h1>

          <p>
            {isEditing
              ? 'Update shipment details, review the invoice, and manage its supporting documents.'
              : savedInvoiceId
                ? 'Continue updating this saved invoice, or reset the form to create a new one.'
                : 'Add shipment details, prepare your invoice, and generate supporting documents.'}
          </p>
        </div>

        <Link
          href="/view-international-invoices"
          className={`${s.button} ${s.secondaryButton}`}
        >
          View all invoices
        </Link>
      </header>

      {message && (
        <div
          className={`${s.alert} ${
            message.type === 'error'
              ? s.errorAlert
              : s.successAlert
          }`}
          role={message.type === 'error' ? 'alert' : 'status'}
        >
          <span>{message.text}</span>

          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
            className={s.dismissButton}
          >
            ×
          </button>
        </div>
      )}

      <form
        ref={formRef}
        onSubmit={handleSave}
        noValidate
        aria-busy={loading}
      >
        <div className={s.workspace}>
          <div className={s.formColumn}>
            <DocumentWizardSteps
              steps={SECTION_LINKS.map(([key, label]) => ({ key, label }))}
              activeStep={step}
              onStepChange={goToStep}
              label="Invoice steps"
              disabled={loading}
            />

            <fieldset
              className={s.formFields}
              disabled={loading}
            >
              <legend className={s.srOnly}>
                Export invoice details
              </legend>

              <div className={s.shipmentSetup} data-invoice-step="0" hidden={step !== 0}>
                <InvoiceModeSelector
                  value={invoiceData.mode}
                  onChange={applyMode}
                  disabled={loading}
                />

                <div className={s.modeDetails}>
                  <ModeDetails
                    mode={invoiceData.mode}
                    details={invoiceData.modeDetails}
                    onChange={updateModeDetails}
                  />
                </div>
              </div>

              {/* ================= INVOICE ================= */}

              <InvoiceDetailsSection
                invoiceData={invoiceData}
                updateInvoiceData={updateInvoiceData}
                step={step}
                numberMode={numberMode}
                numberNotice={numberNotice}
                setNumberNotice={setNumberNotice}
                savedInvoiceId={savedInvoiceId}
                isEditing={isEditing}
                chooseNumberMode={chooseNumberMode}
                checkNumber={checkNumber}
                rootField={rootField}
              />

              {/* ================= SENDER ================= */}

              <SenderDetailsSection
                invoiceData={invoiceData}
                updateInvoiceData={updateInvoiceData}
                updateConsignorDetails={updateConsignorDetails}
                updateConsigneeDetails={updateConsigneeDetails}
                step={step}
                profileSaving={profileSaving}
                profileNotice={profileNotice}
                rememberProfile={rememberProfile}
                setRememberProfile={setRememberProfile}
                consignor={consignor}
                idType={idType}
                saveExporterProfile={saveExporterProfile}
                rootField={rootField}
                senderField={senderField}
              />

              {/* ================= RECIPIENT ================= */}

              <RecipientDetailsSection
                invoiceData={invoiceData}
                updateInvoiceData={updateInvoiceData}
                updateConsignorDetails={updateConsignorDetails}
                updateConsigneeDetails={updateConsigneeDetails}
                step={step}
                receiverField={receiverField}
              />

              {/* ================= SHIPPING ================= */}

              <ShippingDetailsSection
                invoiceData={invoiceData}
                addBox={addBox}
                updateBox={updateBox}
                removeBox={removeBox}
                setVolDivisor={setVolDivisor}
                step={step}
                loading={loading}
                items={items}
                boxes={boxes}
                hasBoxList={hasBoxList}
                rootField={rootField}
              />

              {/* ================= ITEMS ================= */}

              <InvoiceItemsSection
                invoiceData={invoiceData}
                addItem={addItem}
                removeItem={removeItem}
                updateItem={updateItem}
                step={step}
                loading={loading}
                items={items}
                boxes={boxes}
              />
            </fieldset>
            <div className={s.wizardActions}>
              <button
                type="button"
                className={`${s.button} ${s.secondaryButton}`}
                disabled={step === 0 || loading}
                onClick={() => goToStep(step - 1)}
              >
                Previous
              </button>
              <span>Step {step + 1} of {SECTION_LINKS.length}</span>
              {step < SECTION_LINKS.length - 1 && (
                <button
                  type="button"
                  className={`${s.button} ${s.primaryButton}`}
                  disabled={loading}
                  onClick={() => goToStep(step + 1)}
                >
                  Next: {SECTION_LINKS[step + 1][1]}
                </button>
              )}
            </div>
          </div>

          {/* ================= SUMMARY ================= */}

          <aside
            className={s.summaryColumn}
            aria-label="Invoice summary and actions"
          >
            <div className={s.summaryCard}>
              <div className={s.summaryHeader}>
                <h2>Invoice summary</h2>
                <span className={s.badge}>
                  {hasSavedInvoice ? 'Saved invoice' : 'Current form'}
                </span>
              </div>

              <dl className={s.summaryList}>
                <div>
                  <dt>Invoice number</dt>
                  <dd>{invoiceData.invoiceNo || 'Not added'}</dd>
                </div>

                <div>
                  <dt>Recipient</dt>
                  <dd>{consignee.name || 'Not added'}</dd>
                </div>

                <div>
                  <dt>Destination</dt>
                  <dd>{consignee.country || 'Not added'}</dd>
                </div>

                <div>
                  <dt>Line items</dt>
                  <dd>{items.length}</dd>
                </div>

                <div>
                  <dt>Courier</dt>
                  <dd>
                    {CARRIER_LIST.find((c) => c.id === invoiceData.carrier)?.label || 'Not selected'}
                  </dd>
                </div>

                <div>
                  <dt>Shipment mode</dt>
                  <dd>{mode?.label || 'Standard'}</dd>
                </div>
              </dl>

              <div className={s.totalBlock}>
                <span>Total invoice value</span>

                <strong>
                  <small>{currency}</small>{' '}
                  {formatMoney(total, invoiceData.currencyCode)}
                </strong>

                {amountInWords && <p>{amountInWords}</p>}
              </div>

              <div className={s.summaryActions}>
                <button
                  type="submit"
                  className={`${s.button} ${s.primaryButton}`}
                  disabled={loading}
                >
                  {loading
                    ? isEditing
                      ? 'Updating invoice…'
                      : hasSavedInvoice
                        ? 'Updating invoice…'
                        : 'Saving invoice…'
                    : hasSavedInvoice
                      ? 'Update invoice'
                      : 'Save invoice'}
                </button>

                <button
                  type="button"
                  className={`${s.button} ${s.secondaryButton}`}
                  disabled={loading || !canPreview}
                  onClick={() => setShowPreview(true)}
                >
                  Preview & print
                </button>

                <button
                  type="button"
                  className={`${s.button} ${s.secondaryButton}`}
                  disabled={loading || !canPreview}
                  onClick={() => setShowDocs(true)}
                >
                  Open document center
                </button>

                {isEditing ? (
                  <Link
                    href="/view-international-invoices"
                    className={s.resetButton}
                  >
                    Cancel editing
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={s.resetButton}
                    disabled={loading}
                    onClick={handleReset}
                  >
                    Reset form
                  </button>
                )}
              </div>

              {!canPreview && (
                <p className={s.summaryHint}>
                  {previewValidationError}
                </p>
              )}

              <p className={s.summaryHint}>
                Apply document edits in the Document Center,
                and they will be saved with this invoice. New invoices must
                be saved once before document edits can be stored.
              </p>
            </div>
          </aside>
        </div>
      </form>

      {showPreview && (
        <InternationalInvoicePreview
          invoiceData={invoiceData}
          onClose={() => setShowPreview(false)}
        />
      )}

      {showDocs && (
        <ExportDocumentsModal
          invoiceData={invoiceData}
          onClose={() => setShowDocs(false)}
          onSave={applySupportingDocuments}
        />
      )}
    </div>
  );
};

export default InternationalInvoiceForm;
