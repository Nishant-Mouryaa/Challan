import { createClient } from '@supabase/supabase-js';

export async function all(query) {
  const rows = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await query().order('id').range(i, i + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

export async function workspace(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: auth } = await db.auth.getUser((req.headers.authorization || '').replace('Bearer ', ''));
  if (!auth?.user) return res.status(401).json({ error: 'Sign in again.' }), null;
  const { data: member } = await db.from('workspace_memberships').select('workspace_id').eq('user_id', auth.user.id).maybeSingle();
  if (!member) return res.status(403).json({ error: 'No workspace for this account.' }), null;
  const ws = member.workspace_id;
  return { db, ws, own: (table, cols) => () => db.from(table).select(cols).eq('workspace_id', ws) };
}
