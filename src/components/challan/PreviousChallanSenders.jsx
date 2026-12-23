import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../lib/supabaseClient';
import styles from '../../styles/invoiceWorkspace.module.css';

export default function PreviousChallanSenders({ onSelect }) {
  const [senders, setSenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    authenticatedFetch('/api/challans/senders')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data)) throw new Error(data.error || 'Unable to load previous senders.');
        if (!cancelled) setSenders(data);
      })
      .catch((err) => { if (!cancelled) setError(err.message || 'Unable to load previous senders.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  return (
    <div className={styles.field}>
      <label htmlFor="previous-challan-sender"><strong>Use a previous challan sender</strong></label>
      <select id="previous-challan-sender" value="" disabled={loading || !senders.length}
        onChange={(event) => {
          const entry = senders[Number(event.target.value)];
          if (event.target.value !== '' && entry) onSelect(entry.details);
        }}>
        <option value="">{loading ? 'Loading previous senders…' : senders.length ? 'Choose a previous sender and address' : 'No previous senders found'}</option>
        {senders.map(({ details }, index) => (
          <option key={index} value={index}>
            {[details.company, details.careOf, details.address, details.area, details.city, details.state, details.pin].filter(Boolean).join(' · ')}
          </option>
        ))}
      </select>
      {error && <p role="alert">{error} <button type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button></p>}
    </div>
  );
}
