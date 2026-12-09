import Head from 'next/head';
import { useRouter } from 'next/router';
import MainLayout from '../components/Layout/MainLayout';
import InternationalInvoiceForm from '../components/InternationalInvoiceForm';

export default function InternationalInvoice() {
  const router = useRouter();

  // /international-invoice?from=<id> starts a new invoice from an old one
  const from = typeof router.query.from === 'string' ? router.query.from : '';

  return (
    <>
      <Head>
        <title>International Invoice — easyOp</title>
      </Head>
      <MainLayout>
        {router.isReady && (
          <InternationalInvoiceForm key={from || 'new'} cloneFromId={from || null} />
        )}
      </MainLayout>
    </>
  );
}
