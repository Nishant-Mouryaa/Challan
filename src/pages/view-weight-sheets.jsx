import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

import MainLayout from '../components/Layout/MainLayout';
import WeightSheetPreview from '../components/WeightSheetPreview';
import { authenticatedFetch } from '../lib/supabaseClient';
import { formatSheetDate } from '../utils/weightSheet';
import { downloadWeightSheetPdf, weightSheetPdfPages } from '../utils/weightSheetPdf';
import s from '../styles/challanWorkspace.module.css';

export default function ViewWeightSheets() {
  const router = useRouter();
  const [sheets, setSheets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [pdfPages, setPdfPages] = useState([]);
  const [downloadingId, setDownloadingId] = useState('');
  const [pdfError, setPdfError] = useState('');
  const pdfRoot = useRef(null);

  const handleDownloadPdf = async (sheet) => {
    setPdfError('');
    setDownloadingId(sheet.id);
    try {
      const pages = weightSheetPdfPages(sheet);
      flushSync(() => setPdfPages(pages));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await downloadWeightSheetPdf(pdfRoot.current, sheet);
    } catch (error) {
      setPdfError(error.message || 'Unable to download the PDF.');
    } finally {
      setPdfPages([]);
      setDownloadingId('');
    }
  };

  const fetchSheets = async () => {
    setLoadError('');

    try {
      const response = await authenticatedFetch('/api/weight-sheets');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load saved sheets');
      setSheets(data || []);
    } catch (error) {
      console.error('Error fetching weight sheets:', error);
      setLoadError(error.message || 'Failed to load saved sheets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSheets();
  }, []);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredSheets = sheets.filter((sheet) => {
    const searchable = [sheet.sheetNo, sheet.clientName, sheet.location, formatSheetDate(sheet.date)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return !normalizedSearch || searchable.includes(normalizedSearch);
  });

  const handleDelete = async (sheet) => {
    if (!window.confirm(`Delete sheet ${sheet.sheetNo || ''}? This cannot be undone.`)) return;

    try {
      const response = await authenticatedFetch(`/api/weight-sheets/${sheet.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || 'Failed to delete the sheet');
      }
      await fetchSheets();
    } catch (error) {
      console.error('Error deleting weight sheet:', error);
      setLoadError(error.message || 'Failed to delete the sheet');
    }
  };

  const emptyTitle = normalizedSearch
    ? 'No matching sheets'
    : loadError
      ? 'Saved sheets could not be loaded'
      : 'No saved sheets yet';
  const emptyText = normalizedSearch
    ? 'Try another search.'
    : loadError
      ? 'Refresh to try again.'
      : 'Create a sheet and press Save to keep it here.';

  return (
    <>
      <Head>
        <title>Saved weight sheets — easyOp</title>
      </Head>

      <MainLayout>
        <main className={s.listPage}>
          <header className={s.listHeader}>
            <div>
              <div className={s.eyebrow}>SHIPPING TOOLS</div>
              <h1>Saved weight sheets</h1>
              <p>Reopen, edit or download saved weight &amp; dimensions sheets.</p>
            </div>

            <div className={s.listActions}>
              <button
                type="button"
                className={`${s.button} ${s.secondaryButton}`}
                onClick={fetchSheets}
                disabled={loading}
              >
                Refresh
              </button>
              <Link href="/weight-sheet" className={`${s.button} ${s.primaryButton}`}>
                + New sheet
              </Link>
            </div>
          </header>

          {loadError && (
            <div className={s.errorAlert} role="alert">
              {loadError}
            </div>
          )}
          {pdfError && <div className={s.errorAlert} role="alert">{pdfError}</div>}

          <section className={s.listCard} aria-labelledby="sheet-library-heading">
            <div className={s.libraryHeader}>
              <div>
                <h2 id="sheet-library-heading">Sheet library</h2>
                <p>Search by sheet number, client, location or date.</p>
              </div>
              <span className={s.countBadge}>{filteredSheets.length} results</span>
            </div>

            <label className={s.searchBar} aria-label="Search saved sheets">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search sheets…"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </label>

            {loading ? (
              <div className={s.statePanel} role="status">
                <strong>Loading sheets</strong>
                <p>Retrieving your saved sheets…</p>
              </div>
            ) : !filteredSheets.length ? (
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
                    onClick={fetchSheets}
                  >
                    Try again
                  </button>
                ) : (
                  <Link href="/weight-sheet" className={`${s.button} ${s.primaryButton}`}>
                    + Create sheet
                  </Link>
                )}
              </div>
            ) : (
              <div className={s.tableScroller}>
                <table className={s.challanTable}>
                  <thead>
                    <tr>
                      <th scope="col">Sheet</th>
                      <th scope="col">Client</th>
                      <th scope="col">Location</th>
                      <th scope="col">Boxes</th>
                      <th scope="col">Type</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSheets.map((sheet) => (
                      <tr key={sheet.id}>
                        <td>
                          <button
                            type="button"
                            className={s.challanNoButton}
                            onClick={() => router.push(`/edit-weight-sheet?id=${sheet.id}`)}
                          >
                            {sheet.sheetNo || 'Untitled'}
                          </button>
                          <span className={s.subtext}>{formatSheetDate(sheet.date)}</span>
                        </td>
                        <td data-label="Client">{sheet.clientName || 'Unassigned'}</td>
                        <td data-label="Location">{sheet.location || '—'}</td>
                        <td data-label="Boxes">{sheet.boxCount ?? '—'}</td>
                        <td data-label="Type">{sheet.mode === 'pen' ? 'Blank, fill by pen' : 'Entered in system'}</td>
                        <td>
                          <div className={s.rowActions}>
                            <button
                              type="button"
                              className={s.actionButton}
                              onClick={() => router.push(`/edit-weight-sheet?id=${sheet.id}`)}
                              aria-label={`Open sheet ${sheet.sheetNo || ''}`}
                              title="Open, edit or print"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              className={s.actionButton}
                              onClick={() => handleDownloadPdf(sheet)}
                              disabled={Boolean(downloadingId)}
                              aria-label={`Download PDF for sheet ${sheet.sheetNo || ''}`}
                            >
                              {downloadingId === sheet.id ? 'Downloading…' : 'Download PDF'}
                            </button>
                            <button
                              type="button"
                              className={`${s.actionButton} ${s.deleteButton}`}
                              onClick={() => handleDelete(sheet)}
                              aria-label={`Delete sheet ${sheet.sheetNo || ''}`}
                              title="Delete sheet"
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
      {pdfPages.length > 0 && (
        <div ref={pdfRoot} aria-hidden="true" style={{ position: 'fixed', left: '-10000px', top: 0, width: '194mm', pointerEvents: 'none', background: '#fff' }}>
          {pdfPages.map((page, index) => (
            <div key={index} data-weight-pdf-page style={{ width: '194mm', background: '#fff' }}>
              <WeightSheetPreview {...page} forPrint />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
