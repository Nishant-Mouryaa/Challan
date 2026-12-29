import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';

import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import s from '../styles/misBilling.module.css';

const SECTIONS = [
  { key: 'customer', label: 'Customer ledger' },
  { key: 'vendor', label: 'Vendor ledger' },
  { key: 'transactions', label: 'Payments & notes' },
];

const emptyData = { clients: [], vendors: [], entries: [], invoices: [] };
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

async function requestJson(url, options = {}) {
  const response = await authenticatedFetch(url, options);
  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('The server returned an unexpected response.');
  }

  if (!response.ok) {
    throw new Error(result.error || 'The request could not be completed.');
  }

  return result;
}

const inr = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0);

const displayDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
};

const transactionLabels = {
  payment: 'Payment',
  credit_note: 'Credit note',
  debit_note: 'Debit note',
  vendor_bill: 'Vendor bill',
  tds: 'TDS',
  opening_balance: 'Opening balance',
  invoice: 'Invoice',
};

function entryEffect(entry) {
  if (['payment', 'credit_note', 'tds'].includes(entry.transactionType)) {
    return -Number(entry.amount);
  }
  return Number(entry.amount);
}

export default function MisAccountsPage() {
  const [section, setSection] = useState('customer');
  const [data, setData] = useState(emptyData);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    accountType: 'customer',
    clientId: '',
    accountName: '',
    transactionType: 'payment',
    date: today(),
    amount: '',
    documentNo: '',
    paymentMethod: '',
    reference: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const result = await requestJson('/api/mis/accounts');
    setData({
      clients: result.clients || [],
      vendors: result.vendors || [],
      entries: result.entries || [],
      invoices: result.invoices || [],
    });
  }, []);

  useEffect(() => {
    loadData()
      .catch((e) => setError(e.message || 'Unable to load account records.'))
      .finally(() => setLoading(false));
  }, [loadData]);

  const accounts = section === 'customer' ? data.clients : data.vendors;
  const selectedClient = section === 'customer'
    ? data.clients.find((client) => client.id === selectedAccount)
    : null;
  const selectedVendor = section === 'vendor' ? selectedAccount : '';

  const ledger = useMemo(() => {
    const events = [];
    if (section === 'customer' && selectedClient) {
      data.invoices
        .filter((invoice) => invoice.clientId === selectedClient.id && invoice.status === 'issued')
        .forEach((invoice) => {
          events.push({
            id: `invoice-${invoice.id}`,
            date: invoice.date,
            documentNo: invoice.invoiceNo,
            description: 'MIS invoice',
            transactionType: 'invoice',
            amount: invoice.amount,
            effect: Number(invoice.amount),
          });
        });
    }

    data.entries
      .filter((entry) =>
        section === 'customer'
          ? entry.accountType === 'customer' && entry.clientId === selectedAccount
          : entry.accountType === 'vendor' && entry.accountName === selectedVendor
      )
      .forEach((entry) => {
        events.push({
          ...entry,
          description: entry.notes || transactionLabels[entry.transactionType],
          effect: entryEffect(entry),
        });
      });

    events.sort((a, b) =>
      String(a.date).localeCompare(String(b.date)) ||
      a.id.localeCompare(b.id)
    );
    let balance = 0;
    return events.map((event) => {
      balance = Math.round((balance + event.effect) * 100) / 100;
      return { ...event, balance };
    }).reverse();
  }, [data.entries, data.invoices, section, selectedAccount, selectedClient, selectedVendor]);

  const balance = ledger.length ? ledger[0].balance : 0;
  const setField = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const switchSection = (next) => {
    setSection(next);
    setSelectedAccount('');
    setError('');
    setNotice('');
  };

  const switchAccountType = (accountType) => {
    setForm((current) => ({
      ...current,
      accountType,
      clientId: '',
      accountName: '',
      transactionType: 'payment',
    }));
  };

  const saveEntry = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const { entry } = await requestJson('/api/mis/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      await loadData();
      setSelectedAccount(entry.accountType === 'customer' ? entry.clientId : entry.accountName);
      setNotice(`${transactionLabels[entry.transactionType]} saved for ${entry.accountName}.`);
      setForm((current) => ({
        ...current,
        amount: '',
        documentNo: '',
        paymentMethod: '',
        reference: '',
        notes: '',
        date: today(),
      }));
    } catch (e) {
      setError(e.message || 'Unable to save this transaction.');
    } finally {
      setSaving(false);
    }
  };

  const entryOptions = form.accountType === 'customer'
    ? ['payment', 'credit_note', 'debit_note']
    : ['payment', 'credit_note', 'debit_note', 'vendor_bill'];

  return (
    <MainLayout>
      <Head>
        <title>MIS accounts — easyOp</title>
      </Head>

      <div className={s.page}>
        <header className={s.header}>
          <div className={s.eyebrow}>COURIER ACCOUNTING</div>
          <h1>MIS accounts</h1>
          <p>
            Track customer invoices, vendor bills, payments, and credit/debit notes
            together in workspace-scoped ledgers.
          </p>
        </header>

        <nav className={s.tabs} aria-label="MIS accounting sections">
          {SECTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`${s.tab} ${section === item.key ? s.tabActive : ''}`}
              onClick={() => switchSection(item.key)}
              aria-current={section === item.key ? 'page' : undefined}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {error && <div className={s.error} role="alert">{error}</div>}
        {notice && <div className={s.notice} role="status">{notice}</div>}

        {section === 'transactions' ? (
          <TransactionForm
            form={form}
            clients={data.clients}
            vendors={data.vendors}
            entryOptions={entryOptions}
            saving={saving}
            onChange={setField}
            onAccountTypeChange={switchAccountType}
            onSubmit={saveEntry}
          />
        ) : loading ? (
          <p className={s.hint}>Loading account records…</p>
        ) : (
          <section className={s.card}>
            <h2>{section === 'customer' ? 'Customer ledger' : 'Vendor ledger'}</h2>
            <p className={s.hint}>
              {section === 'customer'
                ? 'Issued MIS invoices are added automatically. Payments and notes appear here after they are recorded.'
                : 'Record a vendor bill, payment, or note in Payments & notes to add that vendor to the ledger.'}
            </p>

            {accounts.length > 0 && (
              <label className={s.field} style={{ maxWidth: 420, marginBottom: 18 }}>
                {section === 'customer' ? 'Customer' : 'Vendor'}
                {section === 'customer' ? (
                  <select
                    value={selectedAccount}
                    onChange={(event) => setSelectedAccount(event.target.value)}
                  >
                    <option value="">Select a customer…</option>
                    {data.clients.map((client) => (
                      <option key={client.id} value={client.id}>{client.name}</option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={selectedAccount}
                    onChange={(event) => setSelectedAccount(event.target.value)}
                  >
                    <option value="">Select a vendor…</option>
                    {data.vendors.map((vendor) => (
                      <option key={vendor} value={vendor}>{vendor}</option>
                    ))}
                  </select>
                )}
              </label>
            )}

            {section === 'customer' && !data.clients.length ? (
              <p className={s.hint}>No MIS customers found. Add customers in MIS billing first.</p>
            ) : section === 'vendor' && !data.vendors.length ? (
              <p className={s.hint}>No vendors found yet. Record a vendor transaction to start a vendor ledger.</p>
            ) : selectedAccount ? (
              <>
                <div className={s.stats}>
                  <div className={s.stat}>
                    <strong>{inr(Math.abs(balance))}</strong>
                    <span>{balance < 0 ? 'Credit balance' : 'Outstanding balance'}</span>
                  </div>
                  <div className={s.stat}>
                    <strong>{ledger.length}</strong>
                    <span>Ledger entries</span>
                  </div>
                </div>
                {ledger.length ? (
                  <LedgerTable ledger={ledger} />
                ) : (
                  <p className={s.hint}>No ledger entries for this account yet.</p>
                )}
              </>
            ) : accounts.length > 0 ? (
              <p className={s.hint}>Select an account to view its ledger.</p>
            ) : null}
          </section>
        )}
      </div>
    </MainLayout>
  );
}

function LedgerTable({ ledger }) {
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Document no.</th>
            <th>Description</th>
            <th className={s.num}>Added</th>
            <th className={s.num}>Paid / credited</th>
            <th className={s.num}>Balance</th>
          </tr>
        </thead>
        <tbody>
          {ledger.map((entry) => (
            <tr key={entry.id}>
              <td>{displayDate(entry.date)}</td>
              <td>{transactionLabels[entry.transactionType]}</td>
              <td>{entry.documentNo || '—'}</td>
              <td>{entry.description || entry.reference || '—'}</td>
              <td className={s.num}>{entry.effect > 0 ? inr(entry.amount) : '—'}</td>
              <td className={s.num}>{entry.effect < 0 ? inr(entry.amount) : '—'}</td>
              <td className={s.num}>{inr(entry.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TransactionForm({
  form,
  clients,
  vendors,
  entryOptions,
  saving,
  onChange,
  onAccountTypeChange,
  onSubmit,
}) {
  const field = (key, label, props = {}) => (
    <label className={s.field}>
      {label}
      <input
        type={props.type || 'text'}
        value={form[key]}
        onChange={onChange(key)}
        maxLength={props.maxLength}
        required={props.required}
        list={props.list}
        min={props.min}
        step={props.step}
      />
    </label>
  );

  return (
    <form onSubmit={onSubmit}>
      <section className={s.card}>
        <h2>Record a payment or note</h2>
        <p className={s.hint}>
          Customer invoices are posted automatically. Use this form for receipts,
          vendor bills, and account adjustments. A positive balance is still due.
        </p>
        <div className={s.grid}>
          <label className={s.field}>
            Account type
            <select
              value={form.accountType}
              onChange={(event) => onAccountTypeChange(event.target.value)}
            >
              <option value="customer">Customer</option>
              <option value="vendor">Vendor</option>
            </select>
          </label>
          {form.accountType === 'customer' ? (
            <label className={s.field}>
              Customer
              <select value={form.clientId} onChange={onChange('clientId')} required>
                <option value="">Select a customer…</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              {field('accountName', 'Vendor name', { required: true, maxLength: 160, list: 'mis-vendors' })}
              <datalist id="mis-vendors">
                {vendors.map((vendor) => <option key={vendor} value={vendor} />)}
              </datalist>
            </>
          )}
          <label className={s.field}>
            Transaction type
            <select value={form.transactionType} onChange={onChange('transactionType')}>
              {entryOptions.map((type) => (
                <option key={type} value={type}>{transactionLabels[type]}</option>
              ))}
            </select>
          </label>
          {field('date', 'Date', { type: 'date', required: true })}
          {field('amount', 'Amount (INR)', { type: 'number', required: true, min: '0.01', step: '0.01' })}
          {field('documentNo', 'Document / note no.', { maxLength: 80 })}
          {form.transactionType === 'payment' && field('paymentMethod', 'Payment method', { maxLength: 40 })}
          {field('reference', 'Reference / bank transaction ID', { maxLength: 120 })}
          <label className={`${s.field} ${s.wide}`}>
            Notes
            <textarea value={form.notes} onChange={onChange('notes')} maxLength={1000} />
          </label>
        </div>
        <div className={s.actions}>
          <button type="submit" className={s.primary} disabled={saving}>
            {saving ? 'Saving…' : 'Save transaction'}
          </button>
          <span className={s.hint}>
            {form.transactionType === 'credit_note'
              ? 'A credit note reduces the outstanding balance.'
              : form.transactionType === 'debit_note'
                ? 'A debit note increases the outstanding balance.'
                : form.transactionType === 'vendor_bill'
                  ? 'A vendor bill increases the amount payable.'
                  : 'A payment reduces the outstanding balance.'}
          </span>
        </div>
      </section>
    </form>
  );
}
