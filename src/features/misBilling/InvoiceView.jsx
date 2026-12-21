import React, { useEffect, useState } from 'react';
import { authenticatedFetch } from "../../lib/supabaseClient";
import InvoiceDocument from "../../components/InvoiceDocument";
import s from "../../styles/misBilling.module.css";
import { requestJson, sendJson } from "./shared";

export function InvoiceView({ id, onBack, onError, onNotice }) {
  const [invoice, setInvoice] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let active = true;

    requestJson(`/api/mis/billing/invoices/${id}`)
      .then((result) => active && setInvoice(result.invoice))
      .catch(onError);

    return () => {
      active = false;
    };
  }, [id, onError]);

  const print = () => {
    const done = () => {
      document.body.classList.remove('printing-invoice');
      window.removeEventListener('afterprint', done);
    };

    document.body.classList.add('printing-invoice');
    window.addEventListener('afterprint', done);
    window.print();
  };

  const downloadExcel = async () => {
    setBusy('xlsx');

    try {
      const response = await authenticatedFetch(
        `/api/mis/billing/invoices/${id}?format=xlsx`
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'The Excel file could not be created.');
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');

      link.href = url;
      link.download = `Invoice-${invoice.invoiceNo.replace(/[^A-Za-z0-9-]+/g, '-')}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      onError(e);
    } finally {
      setBusy('');
    }
  };

  const cancel = async () => {
    const ok = window.confirm(
      `Cancel invoice ${invoice.invoiceNo}? Its consignments become billable again. ` +
        'The invoice number stays on record and cannot be reused.'
    );

    if (!ok) return;

    setBusy('cancel');

    try {
      const result = await requestJson(
        `/api/mis/billing/invoices/${id}`,
        sendJson('POST', { action: 'cancel' })
      );

      setInvoice(result.invoice);
      onNotice(`Invoice ${result.invoice.invoiceNo} cancelled.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy('');
    }
  };

  if (!invoice) return <p className={s.hint}>Loading invoice…</p>;

  return (
    <>
      <div className={s.actions} style={{ marginTop: 0, marginBottom: 16 }}>
        <button className={s.secondary} onClick={onBack}>← All invoices</button>
        <button className={s.primary} onClick={print}>Print / save PDF</button>
        <button className={s.secondary} disabled={busy === 'xlsx'} onClick={downloadExcel}>
          {busy === 'xlsx' ? 'Preparing…' : 'Download Excel'}
        </button>
        {invoice.status === 'issued' && (
          <button className={s.danger} disabled={busy === 'cancel'} onClick={cancel}>
            Cancel invoice
          </button>
        )}
      </div>

      <InvoiceDocument invoice={invoice} />
    </>
  );
}
