import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import MainLayout from '../components/Layout/MainLayout';
import QuotationForm from '../components/QuotationForm';
import workspace from '../styles/challanWorkspace.module.css';
import { authenticatedFetch } from '../lib/supabaseClient';

export default function EditQuotation() {
  const router = useRouter();
  const { id } = router.query;
  const [quotation, setQuotation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return undefined;

    let cancelled = false;
    authenticatedFetch(`/api/quotations/${id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to load the quotation');
        if (!cancelled) setQuotation(data);
      })
      .catch((requestError) => {
        console.error('Error fetching quotation:', requestError);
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
        <title>Edit quotation — easyOp</title>
      </Head>
      <MainLayout>
        {loading ? (
          <div className={workspace.page} role="status">Loading quotation…</div>
        ) : quotation ? (
          <QuotationForm key={quotation.id} initialData={quotation} />
        ) : (
          <div className={workspace.page}>
            <div className={workspace.errorAlert} role="alert">{error || 'Quotation not found'}</div>
            <Link href="/view-quotations" className={`${workspace.button} ${workspace.secondaryButton}`}>
              Back to saved quotations
            </Link>
          </div>
        )}
      </MainLayout>
    </>
  );
}
