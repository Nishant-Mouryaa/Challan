import React, { useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../lib/supabaseClient';
import styles from '../styles/invoiceWorkspace.module.css';

export default function PreviousConsignorSelector({ onSelect, selectedId }) {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authenticatedFetch('/api/international-invoices/consignors')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load previous consignors.');
        if (active) setRecords(Array.isArray(data) ? data : []);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records.filter(({ details }) =>
      [details.company, details.address, details.city, details.pin]
        .filter(Boolean).join(' ').toLowerCase().includes(term)
    );
  }, [records, search]);

  return (
    <div className={styles.gridTwo}>
      <div className={styles.field}>
        <label htmlFor="previous-consignor-search">Search previous consignors</label>
        <input id="previous-consignor-search" type="search" value={search}
          onChange={(event) => setSearch(event.target.value)} placeholder="Company, city or PIN" />
      </div>
      <div className={styles.field}>
        <label htmlFor="previous-consignor">Use a previous consignor</label>
        <select id="previous-consignor" value={selectedId} disabled={loading || Boolean(error)}
          onChange={(event) => {
            const record = records.find((item) => item.id === event.target.value);
            if (record) onSelect(record);
          }}>
          <option value="">{loading ? 'Loading consignors...' : filtered.length ? 'Select a consignor' : 'No matching consignors'}</option>
          {filtered.map(({ id, details }) => (
            <option key={id} value={id}>
              {[details.company, details.address, details.city, details.pin].filter(Boolean).join(' · ')}
            </option>
          ))}
        </select>
        {error && <span className={styles.fieldHint} role="alert">{error}</span>}
      </div>
    </div>
  );
}
