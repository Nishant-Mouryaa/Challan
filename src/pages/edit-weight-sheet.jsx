import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import MainLayout from '../components/Layout/MainLayout';
import WeightSheetForm from '../components/WeightSheetForm';
import workspace from '../styles/challanWorkspace.module.css';
import { authenticatedFetch } from '../lib/supabaseClient';

export default function EditWeightSheet() {
  const router = useRouter();
  const { id } = router.query;
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return undefined;

    let cancelled = false;
    authenticatedFetch(`/api/weight-sheets/${id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to load the sheet');
        if (!cancelled) setSheet(data);
      })
      .catch((requestError) => {
        console.error('Error fetching weight sheet:', requestError);
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <>
      <Head>
        <title>Edit Weight & Dimensions Sheet - DC System</title>
      </Head>
      <MainLayout>
        {loading ? (
          <div className={workspace.page} role="status">Loading sheet…</div>
        ) : sheet ? (
          <WeightSheetForm key={sheet.id} initialData={sheet} />
        ) : (
          <div className={workspace.page}>
            <div className={workspace.errorAlert} role="alert">{error || 'Sheet not found'}</div>
            <Link href="/view-weight-sheets" className={`${workspace.button} ${workspace.secondaryButton}`}>
              Back to saved sheets
            </Link>
          </div>
        )}
      </MainLayout>
    </>
  );
}
