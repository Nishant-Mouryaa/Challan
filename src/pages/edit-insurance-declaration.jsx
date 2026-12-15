import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import MainLayout from '../components/Layout/MainLayout';
import InsuranceDeclarationForm from '../components/InsuranceDeclarationForm';
import workspace from '../styles/challanWorkspace.module.css';
import { authenticatedFetch } from '../lib/supabaseClient';

export default function EditInsuranceDeclaration() {
  const router = useRouter();
  const { id } = router.query;
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    authenticatedFetch(`/api/insurance-declarations/${id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to load the declaration');
        if (!cancelled) setRecord(data);
      })
      .catch((requestError) => {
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
      <Head><title>Edit Insurance Declaration — easyOp</title></Head>
      <MainLayout>
        {loading ? (
          <div className={workspace.page} role="status">Loading declaration…</div>
        ) : record ? (
          <InsuranceDeclarationForm key={record.id} initialData={record} />
        ) : (
          <div className={workspace.page}>
            <div className={workspace.errorAlert} role="alert">{error || 'Declaration not found'}</div>
            <Link href="/view-insurance-declarations" className={`${workspace.button} ${workspace.secondaryButton}`}>
              Back to declarations
            </Link>
          </div>
        )}
      </MainLayout>
    </>
  );
}
