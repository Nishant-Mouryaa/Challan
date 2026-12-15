import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import InsuranceDeclarationForm from '../components/InsuranceDeclarationForm';

export default function InsuranceDeclaration() {
  return (
    <>
      <Head>
        <title>Insurance Declaration — easyOp</title>
      </Head>
      <MainLayout>
        <InsuranceDeclarationForm />
      </MainLayout>
    </>
  );
}
