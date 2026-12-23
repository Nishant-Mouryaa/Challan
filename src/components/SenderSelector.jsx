import React, { useState, useEffect } from 'react';
import styles from '../styles/form.module.css';
import sectionStyles from '../styles/challanSections.module.css';
import documentStyles from '../styles/invoiceWorkspace.module.css';
import { authenticatedFetch } from '../lib/supabaseClient';

const SenderSelector = ({ 
  senderId,
  senderDetails, 
  onSenderSelect, 
  onSenderDetailsChange,
  showDetails = true,
  documentLayout = false,
  matchByDetails = true,
}) => {
  const [senders, setSenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSenderId, setSelectedSenderId] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });

  const FIELDS = ['company', 'careOf', 'address', 'area', 'city', 'pin', 'state', 'contactNo', 'email'];
  const clean = (v) => String(v ?? '').trim();
  const selectedSender = senders.find((x) => String(x.id) === String(selectedSenderId));
  const isModified =
    Boolean(selectedSender) &&
    FIELDS.some((f) => clean(senderDetails[f]) !== clean(selectedSender[f]));
  const isCustom = !selectedSender;
  const fieldClass = documentLayout ? documentStyles.field : styles.formControl;
  const rowClass = documentLayout ? documentStyles.gridTwo : styles.formRow;

  useEffect(() => {
    let cancelled = false;
    fetchSenders(() => cancelled);
    return () => { cancelled = true; };
  }, []);

  const fetchSenders = async (isCancelled) => {
    try {
      const response = await authenticatedFetch('/api/senders');
      if (!response.ok) throw new Error('Failed to fetch senders');
      const data = await response.json();
      if (isCancelled()) return;
      setSenders(data);

      const hasSavedSenderDetails = Object.values(senderDetails || {}).some(
        (value) => typeof value === 'string' && value.trim()
      );
      const match =
        data.find((sender) => String(sender.id) === String(senderId)) ||
        (matchByDetails && data.find(
          (sender) =>
            sender.company &&
            sender.company.trim().toLowerCase() ===
              senderDetails.company?.trim().toLowerCase()
        ));

      if (match) {
        setSelectedSenderId(String(match.id));
      } else if (hasSavedSenderDetails) {
        // Challan carries its own one-off sender: keep it, show it as "Custom".
        setSelectedSenderId('');
      } else if (data.length > 0) {
        setSelectedSenderId(String(data[0].id));
        onSenderSelect(data[0]);
      }
    } catch (error) {
      if (isCancelled()) return;
      console.error('Error fetching senders:', error);
      setLoadError(error.message || 'Unable to load senders');
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  };

  const handleSenderChange = (e) => {
    const nextSenderId = e.target.value;
    setNotice({ type: '', text: '' });
    if (isModified && nextSenderId !== String(selectedSenderId) &&
        !window.confirm('You edited the sender details. Switching will discard those edits. Continue?')) {
      return;
    }
    setSelectedSenderId(nextSenderId);
    const picked = senders.find((sender) => String(sender.id) === nextSenderId);
    if (picked) onSenderSelect(picked);
  };

  const payloadFromForm = () =>
    Object.fromEntries(FIELDS.map((f) => [f, clean(senderDetails[f])]));

  const callApi = async (url, method, body) => {
    const response = await authenticatedFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data.error || 'Something went wrong. Please try again.');
      err.existing = data.existing;
      throw err;
    }
    return data;
  };

  const handleSaveAsNew = async () => {
    setBusy(true);
    setNotice({ type: '', text: '' });
    try {
      const created = await callApi('/api/senders', 'POST', payloadFromForm());
      setSenders((prev) => [...prev, created]);
      setSelectedSenderId(String(created.id));
      onSenderSelect(created);
      setNotice({ type: 'success', text: 'Saved as a new sender.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSaved = async () => {
    if (!selectedSender) return;
    if (!window.confirm(`Update the saved sender "${selectedSender.company}"? Future challans will use these details.`)) return;
    setBusy(true);
    setNotice({ type: '', text: '' });
    try {
      const updated = await callApi(`/api/senders/${selectedSender.id}`, 'PUT', payloadFromForm());
      setSenders((prev) => prev.map((x) => (String(x.id) === String(updated.id) ? updated : x)));
      onSenderSelect(updated);
      setNotice({ type: 'success', text: 'Saved sender updated.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSaved = async () => {
    if (!selectedSender) return;
    if (!window.confirm(`Delete the saved sender "${selectedSender.company}"? Existing challans are not affected.`)) return;
    setBusy(true);
    setNotice({ type: '', text: '' });
    try {
      await callApi(`/api/senders/${selectedSender.id}`, 'DELETE');
      const remaining = senders.filter((x) => String(x.id) !== String(selectedSender.id));
      setSenders(remaining);
      if (remaining.length) {
        setSelectedSenderId(String(remaining[0].id));
        onSenderSelect(remaining[0]);
      } else {
        setSelectedSenderId('');
      }
      setNotice({ type: 'success', text: 'Sender deleted.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleFieldChange = (field, value) => {
    onSenderDetailsChange({
      [field]: value,
    });
  };

  if (loading) {
    return <div className={styles.loading}>Loading senders...</div>;
  }

  if (loadError) return <div className={styles.error} role="alert">{loadError}</div>;

  if (!showDetails) {
    return (
      <div className={fieldClass}>
        <label><strong>Select Sender to Prefill</strong></label>
        <select
          value={selectedSenderId}
          onChange={handleSenderChange}
          className={styles.formControl}
        >
          <option value="">Custom sender (not saved)</option>
          {senders.map((sender) => (
            <option key={sender.id} value={sender.id}>
              {sender.company} - {sender.city}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div>
      <div className={fieldClass}>
        <label><strong>Select Sender</strong></label>
        <select 
          value={selectedSenderId}
          onChange={handleSenderChange}
          className={styles.formControl}
        >
          <option value="">Custom sender (not saved)</option>
          {senders.map((sender) => (
            <option key={sender.id} value={sender.id}>
              {sender.company} - {sender.city}
            </option>
          ))}
        </select>
      </div>

      {/* Editable Sender Details */}
      <div className={sectionStyles.senderPanel}>
        <h4 className={sectionStyles.subheading}>Sender information</h4>
        
        <div className={rowClass}>
          <div className={fieldClass}>
            <label>Company Name *</label>
            <input
              type="text"
              value={senderDetails.company || ''}
              onChange={(e) => handleFieldChange('company', e.target.value)}
              placeholder="Company name"
              className={styles.formControl}
            />
          </div>

          <div className={fieldClass}>
            <label>Care Of (Optional)</label>
            <input
              type="text"
              value={senderDetails.careOf || ''}
              onChange={(e) => handleFieldChange('careOf', e.target.value)}
              placeholder="Care Of name"
              className={styles.formControl}
            />
          </div>
        </div>

        <div className={fieldClass}>
          <label>Address *</label>
          <textarea
            value={senderDetails.address || ''}
            onChange={(e) => handleFieldChange('address', e.target.value)}
            placeholder="Full address (use Enter for new lines)"
            className={styles.formControl}
            style={{ minHeight: '80px' }}
          />
        </div>

        <div className={rowClass}>
          <div className={fieldClass}>
            <label>Area / Region (Optional)</label>
            <input
              type="text"
              value={senderDetails.area || ''}
              onChange={(e) => handleFieldChange('area', e.target.value)}
              placeholder="Area or region"
              className={styles.formControl}
            />
          </div>
          <div className={fieldClass}>
            <label>City *</label>
            <input
              type="text"
              value={senderDetails.city || ''}
              onChange={(e) => handleFieldChange('city', e.target.value)}
              placeholder="City"
              className={styles.formControl}
            />
          </div>
        </div>

        <div className={rowClass}>
          <div className={fieldClass}>
            <label>PIN Code *</label>
            <input
              type="text"
              value={senderDetails.pin || ''}
              onChange={(e) => handleFieldChange('pin', e.target.value)}
              placeholder="6-digit PIN"
              className={styles.formControl}
            />
          </div>
          <div className={fieldClass}>
            <label>State *</label>
            <input
              type="text"
              value={senderDetails.state || ''}
              onChange={(e) => handleFieldChange('state', e.target.value)}
              placeholder="State"
              className={styles.formControl}
            />
          </div>
        </div>

        <div className={rowClass}>
          <div className={fieldClass}>
            <label>Contact Number</label>
            <input
              type="tel"
              value={senderDetails.contactNo || ''}
              onChange={(e) => handleFieldChange('contactNo', e.target.value)}
              placeholder="Contact number"
              className={styles.formControl}
            />
          </div>
          <div className={fieldClass}>
            <label>Email</label>
            <input
              type="email"
              value={senderDetails.email || ''}
              onChange={(e) => handleFieldChange('email', e.target.value)}
              placeholder="Email address"
              className={styles.formControl}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem', alignItems: 'center' }}>
          {isCustom && (
            <button type="button" className="btn btn-secondary" onClick={handleSaveAsNew}
              disabled={busy || !clean(senderDetails.company) || !clean(senderDetails.address)}>
              {busy ? 'Saving…' : 'Save as new sender'}
            </button>
          )}
          {!isCustom && isModified && (
            <>
              <button type="button" className="btn btn-primary" onClick={handleUpdateSaved} disabled={busy}>
                Update saved sender
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleSaveAsNew} disabled={busy}>
                Save as new sender
              </button>
              <span style={{ fontSize: '0.85rem', color: '#8a5a00' }}>
                Edited for this challan only until you save.
              </span>
            </>
          )}
          {!isCustom && (
            <button type="button" className="btn btn-secondary" onClick={handleDeleteSaved}
              disabled={busy} style={{ marginLeft: 'auto' }}>
              Delete saved sender
            </button>
          )}
        </div>
        {notice.text && (
          <p role={notice.type === 'error' ? 'alert' : 'status'}
            style={{ marginTop: '0.75rem', fontSize: '0.9rem', color: notice.type === 'error' ? '#b42318' : '#067647' }}>
            {notice.text}
          </p>
        )}

      </div>
    </div>
  );
};

export default SenderSelector;
