import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import WeightSheetForm from '../components/WeightSheetForm';

export default function WeightSheet() {
  return (
    <>
      <Head>
        <title>Weight & Dimensions Sheet - DC System</title>
      </Head>
      <MainLayout>
        <WeightSheetForm />
      </MainLayout>
    </>
  );
}
