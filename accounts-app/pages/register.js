import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { downloadExcel } from '../lib/excel';

const COLS = { type: 'Document', no: 'Number', date: 'Date', customer: 'Customer', gstin: 'GSTIN', state: 'Customer state', supply: 'Supply', original: 'Original invoice', originalDate: 'Original date', rate: 'GST %', taxable: 'Taxable', cgst: 'CGST', sgst: 'SGST', igst: 'IGST', roundOff: 'Round off', total: 'Total', remark: 'Remark' };
const SUMS = ['taxable', 'cgst', 'sgst', 'igst', 'roundOff', 'total'];
let client;

export default function Register() {
  const [month, setMonth] = useState('');
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState('');

  async function load(value) {
    setMonth(value); setRows(null); setMsg('');
    if (!value) return;
    client ||= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const { data } = await client.auth.getSession();
    if (!data.session) return setMsg('Sign in on the Accounts page first.');
    const r = await fetch(`/api/register?month=${value}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
    const json = await r.json();
    r.ok ? setRows(json.rows) : setMsg(json.error);
  }
  const total = Object.fromEntries(SUMS.map((k) => [k, (rows || []).reduce((s, r) => s + Math.round(r[k] * 100), 0) / 100]));
  const save = () => downloadExcel(`sales-register-${month}.xlsx`, Object.values(COLS),
    [...rows, { type: 'Total', ...total }].map((r) => Object.keys(COLS).map((k) => r[k] ?? '')));

  return (
    <main>
      <header><h1>Sales register</h1><Link href="/">Accounts</Link></header>
      <div className="bar"><label>Month <input type="month" value={month} onChange={(e) => load(e.target.value)} /></label>
        <button disabled={!rows} onClick={save}>Download Excel</button></div>
      <p role="status">{msg || (rows && !rows.length ? 'No sales documents in this month.' : '')}</p>
      {rows?.length > 0 && <div className="scroll"><table>
        <thead><tr>{Object.values(COLS).map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{Object.keys(COLS).map((k) => <td key={k}>{r[k]}</td>)}</tr>)}</tbody>
        <tfoot><tr>{Object.keys(COLS).map((k) => <td key={k}>{k === 'type' ? 'Total' : total[k]}</td>)}</tr></tfoot>
      </table></div>}
    </main>
  );
}
