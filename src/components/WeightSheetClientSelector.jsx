import React, { useEffect, useState } from 'react';
import { authenticatedFetch } from '../lib/supabaseClient';
import styles from '../styles/form.module.css';

export default function WeightSheetClientSelector({ selectedClientId, selectedClientName, onSelect }) {
  const [clients, setClients] = useState([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    authenticatedFetch('/api/weight-sheet-clients').then(async (res) => {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load weight-sheet clients.');
      if (active) setClients(data);
    }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await authenticatedFetch('/api/weight-sheet-clients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      const client = await res.json();
      if (!res.ok) throw new Error(client.error || 'Unable to create client.');
      setClients((list) => [...list, client].sort((a, b) => a.name.localeCompare(b.name)));
      onSelect(client);
      setName('');
      setCreating(false);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const legacy = selectedClientId && !clients.some((c) => String(c.id) === String(selectedClientId));
  return <div className={styles.formControl}>
    <label>Weight-sheet client
      <select className={styles.formControl} value={selectedClientId == null ? '' : String(selectedClientId)}
        onChange={(e) => onSelect(clients.find((c) => c.id === e.target.value) || null)}>
        <option value="">Select a weight-sheet client</option>
        {legacy && <option value={String(selectedClientId)}>{selectedClientName || 'Previously linked client'}</option>}
        {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
    {creating ? <div>
      <label>New client name<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
      <button type="button" disabled={busy || !name.trim()} onClick={create}>Save client</button>
      <button type="button" disabled={busy} onClick={() => { setCreating(false); setError(''); }}>Cancel</button>
    </div> : <button type="button" onClick={() => setCreating(true)}>+ Create weight-sheet client</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
