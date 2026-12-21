import React, { useCallback, useEffect, useState } from 'react';
import s from "../../styles/misBilling.module.css";
import { requestJson, inr, shortDate, ICONS } from "./shared";
import { InvoiceView } from "./InvoiceView";

export function InvoicesTab({ openInvoiceId, onOpen, onClose, onError, onNotice }) {
  const [invoices, setInvoices] = useState(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const result = await requestJson('/api/mis/billing/invoices?pageSize=100');
    setInvoices(result.invoices);
  }, []);

  useEffect(() => {
    if (openInvoiceId) return;

    load().catch(onError);
  }, [openInvoiceId, load, onError]);

  if (openInvoiceId) {
    return (
      <InvoiceView
        id={openInvoiceId}
        onBack={onClose}
        onError={onError}
        onNotice={onNotice}
      />
    );
  }

  if (!invoices) return <p className={s.hint}>Loading invoices…</p>;

  if (!invoices.length) {
    return (
      <section className={`${s.card} ${s.empty}`}>
        <div className={s.emptyIcon} aria-hidden="true">{ICONS.invoices}</div>
        <h2>No invoices yet</h2>
        <p className={s.hint}>
          Set your billing profile and a client&apos;s rate card, then create your first
          invoice from <strong>New invoice</strong>.
        </p>
      </section>
    );
  }

  const issued = invoices.filter((inv) => inv.status !== 'cancelled');
  const billed = issued.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const consignments = issued.reduce((sum, inv) => sum + (Number(inv.consignmentCount) || 0), 0);
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? invoices.filter((inv) =>
        `${inv.invoiceNo} ${inv.clientName}`.toLowerCase().includes(needle)
      )
    : invoices;
  const initials = (name = '') =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '—';

  return (
    <>
      <div className={s.stats}>
        <div className={`${s.stat} ${s.statAccent}`}><strong>₹ {inr(billed)}</strong><span>Total billed</span></div>
        <div className={s.stat}><strong>{issued.length}</strong><span>Issued invoices</span></div>
        <div className={s.stat}><strong>{consignments}</strong><span>Consignments billed</span></div>
        <div className={s.stat}><strong>{invoices.length - issued.length}</strong><span>Cancelled</span></div>
      </div>

      <section className={s.card}>
        <div className={s.toolbar}>
          <h2>All invoices</h2>
          <input
            className={s.search}
            type="search"
            placeholder="Search invoice or client"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search invoices"
          />
        </div>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Invoice no.</th>
                <th>Date</th>
                <th>Client</th>
                <th>Period</th>
                <th className={s.num}>Consignments</th>
                <th className={s.num}>Total (₹)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((inv) => (
                <tr key={inv.id} className={s.rowLink} onClick={() => onOpen(inv.id)}>
                  <td><span className={s.invNo}>{inv.invoiceNo}</span></td>
                  <td className={s.muted}>{shortDate(inv.invoiceDate)}</td>
                  <td>
                    <span className={s.clientCell}>
                      <span className={s.avatar} aria-hidden="true">{initials(inv.clientName)}</span>
                      <span>{inv.clientName}</span>
                    </span>
                  </td>
                  <td className={s.muted}>{shortDate(inv.periodFrom)} – {shortDate(inv.periodTo)}</td>
                  <td className={s.num}>{inv.consignmentCount}</td>
                  <td className={s.num}><strong>{inv.status === 'cancelled' ? '—' : inr(inv.total)}</strong></td>
                  <td>
                    <span className={`${s.badge} ${inv.status === 'cancelled' ? s.badgeCancelled : s.badgeOk}`}>
                      {inv.status === 'cancelled' ? 'Cancelled' : 'Issued'}
                    </span>
                  </td>
                </tr>
              ))}
              {!visible.length && (
                <tr><td colSpan={7} className={s.muted} style={{ textAlign: 'center', padding: 28 }}>No invoices match “{query}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
