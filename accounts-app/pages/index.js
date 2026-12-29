import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { statement, ageing, LABEL } from '../lib/ledger.mjs';
import { downloadExcel } from '../lib/excel';

let client;
const supa = () => (client ||= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
const money = (n) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const AGES = ['0–30 days', '31–60', '61–90', 'Over 90'];

export default function Accounts() {
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [id, setId] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState('payment');

  useEffect(() => {
    const { data: sub } = supa().auth.onAuthStateChange((_, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function api(body) {
    const r = await fetch('/api/accounts', { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const json = await r.json();
    if (!r.ok) throw new Error(json.error);
    return json;
  }
  const load = () => api().then(setData).catch((e) => setMsg(e.message));
  useEffect(() => { if (session) load(); }, [session?.user.id]);

  async function signIn(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const { error } = await supa().auth.signInWithPassword(f);
    setMsg(error?.message || '');
  }
  async function save(e) {
    e.preventDefault();
    const form = e.target;
    setBusy(true);
    try {
      await api({ ...Object.fromEntries(new FormData(form)), clientId: id });
      form.reset(); setType('payment'); setMsg('Entry saved.'); await load();
    } catch (err) { setMsg(err.message); }
    setBusy(false);
  }

  if (!session) return (
    <main><h1>Accounts</h1>
      <form onSubmit={signIn}>
        <input name="email" type="email" placeholder="Email" required />
        <input name="password" type="password" placeholder="Password" required />
        <button>Sign in</button>
      </form><p role="status">{msg}</p></main>
  );
  if (!data) return <main><p>{msg || 'Loading…'}</p></main>;

  const asOf = range.to || today();
  const rowsOf = (cid) => data.rows.filter((r) => r.clientId === cid);
  const who = data.clients.find((c) => c.id === id);
  const st = who && statement(rowsOf(id), range.from, range.to);
  const dues = data.clients.map((c) => ({ ...c, ...ageing(rowsOf(c.id), asOf) })).filter((c) => c.due !== 0);

  const exportLedger = () => downloadExcel(`ledger-${who.name}.xlsx`,
    ['Date', 'Particulars', 'Reference', 'Debit', 'Credit', 'Balance'],
    [[range.from, 'Brought forward', '', '', '', st.opening], ...st.lines.map((l) => [l.date, LABEL[l.type], l.ref, l.debit, l.credit, l.balance]), ['', 'Closing balance', '', '', '', st.closing]]);
  const exportDues = () => downloadExcel(`outstanding-${asOf}.xlsx`, ['Customer', ...AGES, 'Total due'], dues.map((c) => [c.name, ...c.buckets, c.due]));

  return (
    <main>
      <header className="noprint"><h1>Accounts</h1><Link href="/register">Sales register</Link><button onClick={() => supa().auth.signOut()}>Sign out</button></header>
      <div className="bar noprint">
        <select aria-label="Customer" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">All customers: outstanding</option>
          {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {['from', 'to'].map((k) => <label key={k}>{k === 'from' ? 'From' : 'To'} <input type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} /></label>)}
        <button onClick={who ? exportLedger : exportDues}>Download Excel</button>
        <button onClick={() => window.print()}>Print or save PDF</button>
      </div>
      <p role="status" className="noprint">{msg}</p>
      <h2>{who ? `Statement of account: ${who.name}` : `Outstanding as of ${asOf}`}</h2>
      <div className="scroll"><table>
        {who ? <>
          <thead><tr><th>Date</th><th>Particulars</th><th>Reference</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead>
          <tbody>
            <tr><td>{range.from}</td><td>Brought forward</td><td /><td /><td /><td>{money(st.opening)}</td></tr>
            {st.lines.map((l, i) => <tr key={i}><td>{l.date}</td><td>{LABEL[l.type]}</td><td>{l.ref}</td><td>{l.debit ? money(l.debit) : ''}</td><td>{l.credit ? money(l.credit) : ''}</td><td>{money(l.balance)}</td></tr>)}
          </tbody>
          <tfoot><tr><td colSpan="5">Closing balance (negative means advance)</td><td>{money(st.closing)}</td></tr></tfoot>
        </> : <>
          <thead><tr><th>Customer</th>{AGES.map((a) => <th key={a}>{a}</th>)}<th>Total due</th></tr></thead>
          <tbody>{dues.map((c) => <tr key={c.id}><td><button className="link" onClick={() => setId(c.id)}>{c.name}</button></td>{c.buckets.map((b, i) => <td key={i}>{money(b)}</td>)}<td>{money(c.due)}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan="5">Total</td><td>{money(dues.reduce((s, c) => s + c.due, 0))}</td></tr></tfoot>
        </>}
      </table></div>
      {who && <form className="bar noprint" onSubmit={save}>
        <select name="type" aria-label="Entry type" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(LABEL).filter(([k]) => k !== 'invoice').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {type.endsWith('_note') && <select name="invoiceId" aria-label="Original invoice" required>
          <option value="">Original invoice</option>
          {rowsOf(id).filter((r) => r.type === 'invoice').map((r) => <option key={r.id} value={r.id}>{r.ref} ({r.date})</option>)}
        </select>}
        <input name="date" type="date" aria-label="Entry date" defaultValue={today()} required />
        <input name="amount" type="number" step="0.01" min="0.01" placeholder={type.endsWith('_note') ? 'Amount before GST' : 'Amount'} required />
        <input name="reference" placeholder="UTR, cheque or note no." />
        <button disabled={busy}>Save entry</button>
      </form>}
    </main>
  );
}
