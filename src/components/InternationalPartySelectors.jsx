import React, { useEffect, useState } from 'react';
import SenderSelector from './SenderSelector';
import ClientSelector from './ClientSelector';
import { authenticatedFetch } from '../lib/supabaseClient';
import {
  INTERNATIONAL_EXPORTER_PROFILE_FIELDS,
  PROFILE_PREFERENCE_FIELDS,
} from '../data/internationalExporterProfile.mjs';
import styles from '../styles/invoiceWorkspace.module.css';

const InternationalPartySelectors = ({
  invoiceData,
  updateInvoiceData,
  updateConsignorDetails,
  updateConsigneeDetails,
  showSender,
  showReceiver,
}) => {
  const consignor = invoiceData.consignorDetails || {};
  const consignee = invoiceData.consigneeDetails || {};
  const [previousConsignees, setPreviousConsignees] = useState([]);
  const [loadingPreviousConsignees, setLoadingPreviousConsignees] =
    useState(false);
  const [previousConsigneesError, setPreviousConsigneesError] = useState('');
  const [exporterProfileError, setExporterProfileError] = useState('');

  useEffect(() => {
    if (!showSender || !invoiceData.senderId) return undefined;

    let cancelled = false;

    const loadExporterProfile = async () => {
      setExporterProfileError('');

      try {
        const response = await authenticatedFetch(
          `/api/exporter-profile?senderId=${encodeURIComponent(
            invoiceData.senderId
          )}`
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Unable to load exporter profile.');
        }

        if (!cancelled && result.profile) {
          const blankProfileValues = Object.fromEntries(
            INTERNATIONAL_EXPORTER_PROFILE_FIELDS
              .filter(([field]) => field !== 'gstin')
              .filter(([field]) => !String(invoiceData[field] || '').trim())
              .map(([field]) => [field, result.profile[field] || ''])
          );

          if (Object.keys(blankProfileValues).length > 0) {
            updateInvoiceData(blankProfileValues);
          }
          if (!String(consignor.gstin || '').trim() && result.profile.gstin) {
            updateConsignorDetails({ gstin: result.profile.gstin });
          }
        }
      } catch (error) {
        console.error('Unable to load saved exporter profile:', error);
        if (!cancelled) {
          setExporterProfileError(
            'Saved exporter details could not be loaded. You can still enter them manually.'
          );
        }
      }
    };

    loadExporterProfile();

    return () => {
      cancelled = true;
    };
  }, [
    invoiceData.senderId,
    showSender,
    updateInvoiceData,
    updateConsignorDetails,
  ]);

  useEffect(() => {
    if (!showReceiver) return undefined;

    let cancelled = false;

    const loadPreviousConsignees = async () => {
      setLoadingPreviousConsignees(true);
      setPreviousConsigneesError('');

      try {
        const response = await authenticatedFetch('/api/international-invoices');
        if (!response.ok) {
          throw new Error('Failed to load previous invoice recipients');
        }

        const invoices = await response.json();
        if (!Array.isArray(invoices)) {
          throw new Error('Unexpected response while loading previous recipients');
        }

        const seen = new Set();
        const recipients = [];

        invoices.forEach((invoice) => {
          const consigneeDetails = invoice?.consigneeDetails;
          if (!consigneeDetails || typeof consigneeDetails !== 'object') return;

          const details = {
            name: consigneeDetails.name || '',
            company: consigneeDetails.company || '',
            address: consigneeDetails.address || '',
            city: consigneeDetails.city || '',
            pin: consigneeDetails.pin || '',
            country: consigneeDetails.country || '',
            phone: consigneeDetails.phone || '',
            email: consigneeDetails.email || '',
          };
          const normalizedDetails = Object.values(details)
            .map((value) => String(value).trim().replace(/\s+/g, ' ').toLowerCase())
            .join('\u001f');

          if (
            (!details.name && !details.company && !details.address) ||
            seen.has(normalizedDetails)
          ) {
            return;
          }

          seen.add(normalizedDetails);
          recipients.push({
            id: String(invoice.id || normalizedDetails),
            details,
          });
        });

        if (!cancelled) setPreviousConsignees(recipients);
      } catch (error) {
        console.error('Error fetching previous invoice recipients:', error);
        if (!cancelled) {
          setPreviousConsigneesError(
            error.message || 'Unable to load previous invoice recipients'
          );
        }
      } finally {
        if (!cancelled) setLoadingPreviousConsignees(false);
      }
    };

    loadPreviousConsignees();
    return () => {
      cancelled = true;
    };
  }, [showReceiver]);

  const selectSender = (sender) => {
    if (!sender) return;

    const changedSender =
      String(invoiceData.senderId || '') !== String(sender.id);
    updateInvoiceData({
      senderId: sender.id,
      ...(changedSender
        ? Object.fromEntries(
            INTERNATIONAL_EXPORTER_PROFILE_FIELDS.filter(
              ([field]) => !PROFILE_PREFERENCE_FIELDS.includes(field)
            ).map(([field]) => [field, ''])
          )
        : {}),
    });
    updateConsignorDetails({
      company: sender.company || '',
      address: sender.address || '',
      area: sender.area || '',
      city: sender.city || '',
      pin: sender.pin || '',
      phone: sender.contactNo || '',
      gstin: changedSender ? '' : consignor.gstin || '',
    });
  };

  const selectClient = (client) => {
    if (!client) {
      updateConsigneeDetails({ clientId: null });
      return;
    }

    updateConsigneeDetails({
      clientId: client.id,
      name: client.name || '',
      company: client.company || '',
      address: client.address || '',
      city: client.city || '',
      pin: client.pin || '',
      country: client.country || '',
      phone: client.contactNo || '',
      email: client.email || '',
    });
  };

  const selectPreviousConsignee = (event) => {
    const recipientId = event.target.value;
    const recipient = previousConsignees.find(
      (item) => item.id === recipientId
    );
    if (!recipient) return;

    updateConsigneeDetails({
      clientId: null,
      ...recipient.details,
    });
  };

  return (
    <>
      {showSender && (
        <>
          <SenderSelector
            senderId={invoiceData.senderId}
            senderDetails={{
              company: consignor.company || '',
              address: consignor.address || '',
              area: consignor.area || '',
              city: consignor.city || '',
              pin: consignor.pin || '',
              contactNo: consignor.phone || '',
            }}
            onSenderSelect={selectSender}
            onSenderDetailsChange={(details) =>
              updateConsignorDetails({
                ...details,
                phone: details.contactNo,
              })
            }
            showDetails={false}
          />
          {exporterProfileError && (
            <div className={`${styles.alert} ${styles.errorAlert}`} role="alert">
              {exporterProfileError}
            </div>
          )}
        </>
      )}
      {showReceiver && (
        <div className={styles.partySelectorOptions}>
          <ClientSelector
            onSelect={selectClient}
            selectedClientId={consignee.clientId}
          />
          <div className={styles.field}>
            <label htmlFor="previous-invoice-consignee">
              Use a recipient from a previous invoice
            </label>
            <select
              id="previous-invoice-consignee"
              value=""
              onChange={selectPreviousConsignee}
              disabled={
                loadingPreviousConsignees || previousConsignees.length === 0
              }
            >
              <option value="">
                {loadingPreviousConsignees
                  ? 'Loading previous recipients...'
                  : previousConsigneesError
                    ? 'Previous recipients unavailable'
                    : previousConsignees.length > 0
                      ? 'Select a previous recipient'
                      : 'No previous invoice recipients'}
              </option>
              {previousConsignees.map(({ id, details }) => {
                const label = [
                  details.name || details.company || 'Unnamed recipient',
                  details.company && details.company !== details.name
                    ? details.company
                    : '',
                  details.address,
                  [details.city, details.country].filter(Boolean).join(', '),
                ]
                  .filter(Boolean)
                  .join(' — ');

                return (
                  <option key={id} value={id}>
                    {label}
                  </option>
                );
              })}
            </select>
            {previousConsigneesError && (
              <div
                className={`${styles.alert} ${styles.errorAlert}`}
                role="alert"
              >
                Previous invoice recipients could not be loaded:{' '}
                {previousConsigneesError}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default InternationalPartySelectors;
