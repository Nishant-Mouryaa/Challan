import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import s from '../styles/challanWorkspace.module.css';

export default function ViewInsuranceDeclarations() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchRecords = async () => {
    setLoadError('');
    try {
      const response = await authenticatedFetch('/api/insurance-declarations');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load saved declarations');
      setRecords(data || []);
    } catch (error) {
      setLoadError(error.message || 'Failed to load saved declarations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredRecords = records.filter((record) => {
    const text = [
      record.declarationNo,
      record.customerName,
      record.cnoteNo,
      record.origin,
      record.destination,
      record.declarationDate,
    ].filter(Boolean).join(' ').toLowerCase();
    return !normalizedSearch || text.includes(normalizedSearch);
  });

  const handleDelete = async (record) => {
    if (!window.confirm(`Delete declaration ${record.declarationNo || ''}? This cannot be undone.`)) return;
    try {
      const response = await authenticatedFetch(`/api/insurance-declarations/${record.id}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || 'Failed to delete the declaration');
      }
      await fetchRecords();
    } catch (error) {
      setLoadError(error.message || 'Failed to delete the declaration');
    }
  };

  return (
    <>
      <Head><title>Saved Insurance Declarations — easyOp</title></Head>
      <MainLayout>
        <main className={s.listPage}>
          <header className={s.listHeader}>
            <div>
              <div className={s.eyebrow}>SHIPMENT INSURANCE</div>
              <h1>Saved insurance declarations</h1>
              <p>Reopen, edit, print or delete high-value shipment declarations.</p>
            </div>
            <div className={s.listActions}>
              <button type="button" className={`${s.button} ${s.secondaryButton}`} onClick={fetchRecords} disabled={loading}>Refresh</button>
              <Link href="/insurance-declaration" className={`${s.button} ${s.primaryButton}`}>+ New declaration</Link>
            </div>
          </header>

          {loadError && <div className={s.errorAlert} role="alert">{loadError}</div>}

          <section className={s.listCard} aria-labelledby="declaration-library-heading">
            <div className={s.libraryHeader}>
              <div>
                <h2 id="declaration-library-heading">Declaration library</h2>
                <p>Search by declaration, C/N, customer or route.</p>
              </div>
              <span className={s.countBadge}>{filteredRecords.length} results</span>
            </div>

            <label className={s.searchBar} aria-label="Search saved declarations">
              <span aria-hidden="true">⌕</span>
              <input type="search" placeholder="Search declarations…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
            </label>

            {loading ? (
              <div className={s.statePanel} role="status"><strong>Loading declarations</strong><p>Retrieving saved declarations…</p></div>
            ) : !filteredRecords.length ? (
              <div className={s.statePanel}>
                <strong>{normalizedSearch ? 'No matching declarations' : 'No saved declarations yet'}</strong>
                <p>{normalizedSearch ? 'Try another search.' : 'Create a declaration and press Save to keep it here.'}</p>
                {normalizedSearch ? (
                  <button type="button" className={`${s.button} ${s.secondaryButton}`} onClick={() => setSearchTerm('')}>Clear search</button>
                ) : (
                  <Link href="/insurance-declaration" className={`${s.button} ${s.primaryButton}`}>+ Create declaration</Link>
                )}
              </div>
            ) : (
              <div className={s.tableScroller}>
                <table className={s.challanTable}>
                  <thead>
                    <tr>
                      <th scope="col">Declaration</th>
                      <th scope="col">Customer</th>
                      <th scope="col">C/N No.</th>
                      <th scope="col">Route</th>
                      <th scope="col">Insurance</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr key={record.id}>
                        <td>
                          <Link href={`/edit-insurance-declaration?id=${record.id}`} className={s.challanNoButton}>
                            {record.declarationNo}
                          </Link>
                          <div className={s.subText}>{record.declarationDate}</div>
                        </td>
                        <td data-label="Customer">{record.customerName || '—'}</td>
                        <td data-label="C/N No.">{record.cnoteNo || '—'}</td>
                        <td data-label="Route">{record.origin || record.destination ? `${record.origin || '—'} → ${record.destination || '—'}` : '—'}</td>
                        <td data-label="Insurance">{record.insuranceStatus === 'insured' ? 'Insured' : 'Not insured'}</td>
                        <td>
                          <div className={s.rowActions}>
                            <Link href={`/edit-insurance-declaration?id=${record.id}`} className={`${s.button} ${s.rowButton}`}>Open</Link>
                            <button type="button" className={`${s.button} ${s.rowButtonDanger}`} onClick={() => handleDelete(record)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </MainLayout>
    </>
  );
}
