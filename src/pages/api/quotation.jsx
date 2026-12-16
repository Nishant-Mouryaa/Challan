import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import QuotationForm from '../components/QuotationForm';

export default function Quotation() {
  return (
    <>
      <Head>
        <title>New quotation — easyOp</title>
      </Head>
      <MainLayout>
        <QuotationForm />
      </MainLayout>
    </>
  );
}
