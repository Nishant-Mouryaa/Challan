import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import { formatQuotationDate } from '../data/quotationDefaults';
import s from '../styles/challanWorkspace.module.css';

export default function ViewQuotations() {
  const router = useRouter();
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchQuotations = async () => {
    setLoadError('');

    try {
      const response = await authenticatedFetch('/api/quotations');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load saved quotations');
      setQuotations(data || []);
    } catch (error) {
      console.error('Error fetching quotations:', error);
      setLoadError(error.message || 'Failed to load saved quotations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
  }, []);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredQuotations = quotations.filter((quotation) => {
    const searchable = [quotation.quotationNo, quotation.toCompany, quotation.toName, formatQuotationDate(quotation.date)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return !normalizedSearch || searchable.includes(normalizedSearch);
  });

  const handleDelete = async (quotation) => {
    if (!window.confirm(`Delete quotation ${quotation.quotationNo || ''}? This cannot be undone.`)) return;

    try {
      const response = await authenticatedFetch(`/api/quotations/${quotation.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || 'Failed to delete the quotation');
      }
      await fetchQuotations();
    } catch (error) {
      console.error('Error deleting quotation:', error);
      setLoadError(error.message || 'Failed to delete the quotation');
    }
  };

  const emptyTitle = normalizedSearch
    ? 'No matching quotations'
    : loadError
      ? 'Saved quotations could not be loaded'
      : 'No saved quotations yet';
  const emptyText = normalizedSearch
    ? 'Try another search.'
    : loadError
      ? 'Refresh to try again.'
      : 'Create a quotation and press Save to keep it here.';

  return (
    <>
      <Head>
        <title>Saved quotations — easyOp</title>
      </Head>

      <MainLayout>
        <main className={s.listPage}>
          <header className={s.listHeader}>
            <div>
              <div className={s.eyebrow}>CLIENT OFFERS</div>
              <h1>Saved quotations</h1>
              <p>Reopen, edit, copy for another client, print or download your quotations as PDF.</p>
            </div>

            <div className={s.listActions}>
              <button
                type="button"
                className={`${s.button} ${s.secondaryButton}`}
                onClick={fetchQuotations}
                disabled={loading}
              >
                Refresh
              </button>
              <Link href="/quotation" className={`${s.button} ${s.primaryButton}`}>
                + New quotation
              </Link>
            </div>
          </header>

          {loadError && (
            <div className={s.errorAlert} role="alert">
              {loadError}
            </div>
          )}

          <section className={s.listCard} aria-labelledby="quotation-library-heading">
            <div className={s.libraryHeader}>
              <div>
                <h2 id="quotation-library-heading">Quotation library</h2>
                <p>Search by quotation number, company, contact or date.</p>
              </div>
              <span className={s.countBadge}>{filteredQuotations.length} results</span>
            </div>

            <label className={s.searchBar} aria-label="Search saved quotations">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search quotations…"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </label>

            {loading ? (
              <div className={s.statePanel} role="status">
                <strong>Loading quotations</strong>
                <p>Retrieving your saved quotations…</p>
              </div>
            ) : !filteredQuotations.length ? (
              <div className={s.statePanel}>
                <strong>{emptyTitle}</strong>
                <p>{emptyText}</p>
                {normalizedSearch ? (
                  <button
                    type="button"
                    className={`${s.button} ${s.secondaryButton}`}
                    onClick={() => setSearchTerm('')}
                  >
                    Clear search
                  </button>
                ) : loadError ? (
                  <button
                    type="button"
                    className={`${s.button} ${s.secondaryButton}`}
                    onClick={fetchQuotations}
                  >
                    Try again
                  </button>
                ) : (
                  <Link href="/quotation" className={`${s.button} ${s.primaryButton}`}>
                    + Create quotation
                  </Link>
                )}
              </div>
            ) : (
              <div className={s.tableScroller}>
                <table className={s.challanTable}>
                  <thead>
                    <tr>
                      <th scope="col">Quotation</th>
                      <th scope="col">Company</th>
                      <th scope="col">Attention</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredQuotations.map((quotation) => (
                      <tr key={quotation.id}>
                        <td>
                          <button
                            type="button"
                            className={s.challanNoButton}
                            onClick={() => router.push(`/edit-quotation?id=${quotation.id}`)}
                          >
                            {quotation.quotationNo || 'Untitled'}
                          </button>
                          <span className={s.subtext}>{formatQuotationDate(quotation.date)}</span>
                        </td>
                        <td data-label="Company">{quotation.toCompany || '—'}</td>
                        <td data-label="Attention">{quotation.toName || '—'}</td>
                        <td>
                          <div className={s.rowActions}>
                            <button
                              type="button"
                              className={s.actionButton}
                              onClick={() => router.push(`/edit-quotation?id=${quotation.id}`)}
                              aria-label={`Open quotation ${quotation.quotationNo || ''}`}
                              title="Open, edit, print or download"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              className={`${s.actionButton} ${s.deleteButton}`}
                              onClick={() => handleDelete(quotation)}
                              aria-label={`Delete quotation ${quotation.quotationNo || ''}`}
                              title="Delete quotation"
                            >
                              Delete
                            </button>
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
