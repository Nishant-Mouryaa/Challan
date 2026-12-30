import { requireWorkspace } from './apiAuth';
import { getSupabaseAdmin } from './supabaseAdmin';

const recordFields = {
  client: ['name', 'address', 'city', 'state', 'pin', 'contactNo', 'email', 'contactPerson', 'weightBillingCycleDay'],
  sender: [
    'company',
    'careOf',
    'address',
    'area',
    'city',
    'pin',
    'state',
    'contactNo',
    'email',
  ],
  product: ['code', 'name', 'category', 'price'],
};

const GENERIC_ERROR = 'Please provide valid required fields';

const normalizeText = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Returns { record } on success or { error } with a message the UI can show.
export function normalizeRecord(kind, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: GENERIC_ERROR };
  }

  const record = Object.fromEntries(
    recordFields[kind]
      .filter((field) => field in body)
      .map((field) => [field, body[field]])
  );

  for (const field of recordFields[kind]) {
    if (field === 'price') {
      if (field in record) {
        if (
          record.price === null ||
          record.price === '' ||
          !Number.isFinite(Number(record.price))
        ) {
          return { error: 'Price must be a valid number' };
        }
        record.price = Number(record.price);
      }
      continue;
    }
    if (field in record && typeof record[field] !== 'string') {
      return { error: GENERIC_ERROR };
    }
    if (typeof record[field] === 'string') record[field] = record[field].trim();
  }

  if (kind === 'client' && (!record.name || !record.address)) {
    return { error: 'Client name and address are required' };
  }
  if (kind === 'sender' && (!record.company || !record.address)) {
    return { error: 'Sender company and address are required' };
  }
  if (
    kind === 'product' &&
    (!record.code || !record.name || record.price === undefined || record.price < 0)
  ) {
    return { error: GENERIC_ERROR };
  }

  if (kind === 'client' || kind === 'sender') {
    if (record.pin && !/^[1-9]\d{5}$/.test(record.pin)) {
      return { error: 'PIN code must be 6 digits' };
    }
    if (record.contactNo && record.contactNo.replace(/\D/g, '').length < 10) {
      return { error: 'Contact number must have at least 10 digits' };
    }
  }
  if (kind === 'client' && record.contactPerson && record.contactPerson.length > 80) {
    return { error: 'Contact person name is too long' };
  }

  if (kind === 'client' && record.weightBillingCycleDay &&
      !/^(?:[1-9]|[12]\d|3[01])$/.test(record.weightBillingCycleDay)) {
    return { error: 'Weight billing cycle day must be between 1 and 31' };
  }

  return { record };
}

// Same client = same name AND same PIN. If either side has no PIN, compare addresses instead.
export function isSameClient(existing = {}, incoming = {}) {
  if (normalizeText(existing.name) !== normalizeText(incoming.name)) return false;
  if (existing.pin && incoming.pin) return existing.pin === incoming.pin;
  return normalizeText(existing.address) === normalizeText(incoming.address);
}

// Same sender = same company AND same PIN (or same address when a PIN is missing).
export function isSameSender(existing = {}, incoming = {}) {
  if (normalizeText(existing.company) !== normalizeText(incoming.company)) return false;
  if (existing.pin && incoming.pin) return existing.pin === incoming.pin;
  return normalizeText(existing.address) === normalizeText(incoming.address);
}

function toRecord(row) {
  const { legacyId, ...payload } = row.payload;
  return { ...payload, id: legacyId ?? row.id };
}

export async function handleBusinessRecords(req, res, kind) {
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const access = await requireWorkspace(req, res);
  if (!access) return;

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('business_records')
        .select('id, payload')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', kind)
        .order('id');

      if (error) throw error;
      return res.status(200).json(data.filter((row) => kind !== 'client' || !row.payload?.weightSheetClient).map(toRecord));
    }

    const { record: payload, error: validationError } = normalizeRecord(kind, req.body);
    if (!payload) {
      return res.status(400).json({ error: validationError || GENERIC_ERROR });
    }

    if (kind === 'client') {
      const { data: existing, error: lookupError } = await supabase
        .from('business_records')
        .select('id, payload')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', 'client');

      if (lookupError) throw lookupError;

      const duplicate = existing.find((row) => !row.payload?.weightSheetClient && isSameClient(row.payload, payload));
      if (duplicate) {
        return res.status(409).json({
          error: 'A saved client with the same name and PIN already exists.',
          existing: toRecord(duplicate),
        });
      }
    }

    if (kind === 'sender') {
      const { data: existing, error: lookupError } = await supabase
        .from('business_records')
        .select('id, payload')
        .eq('workspace_id', access.workspace.id)
        .eq('kind', 'sender');

      if (lookupError) throw lookupError;

      const duplicate = existing.find((row) => isSameSender(row.payload, payload));
      if (duplicate) {
        return res.status(409).json({
          error: 'A saved sender with the same company and PIN already exists.',
          existing: toRecord(duplicate),
        });
      }
    }

    const { data, error } = await supabase
      .from('business_records')
      .insert({
        workspace_id: access.workspace.id,
        kind,
        payload,
      })
      .select('id, payload')
      .single();

    if (error) throw error;
    return res.status(201).json(toRecord(data));
  } catch (error) {
    console.error(`Error handling ${kind} records:`, error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      error:
        status === 503
          ? error.message
          : `Unable to load or save ${kind} records`,
    });
  }
}

// PUT (update) and DELETE for a single saved record, e.g. /api/senders/12.
// The id the UI sees is payload.legacyId when present, otherwise the row id.
export async function handleBusinessRecordItem(req, res, kind) {
  if (!['PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'PUT, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const access = await requireWorkspace(req, res);
  if (!access) return;

  try {
    const supabase = getSupabaseAdmin();
    const wanted = String(req.query.id);

    const { data: rows, error: lookupError } = await supabase
      .from('business_records')
      .select('id, payload')
      .eq('workspace_id', access.workspace.id)
      .eq('kind', kind);
    if (lookupError) throw lookupError;

    const current = rows.find((row) => String(row.payload?.legacyId ?? row.id) === wanted);
    if (!current) return res.status(404).json({ error: `Saved ${kind} not found` });
    if (kind === 'client' && current.payload?.weightSheetClient) {
      return res.status(404).json({ error: 'Saved client not found' });
    }

    if (req.method === 'DELETE') {
      const { error } = await supabase
        .from('business_records')
        .delete()
        .eq('id', current.id)
        .eq('workspace_id', access.workspace.id);
      if (error) throw error;
      return res.status(200).json({ success: true });
    }

    const { record: payload, error: validationError } = normalizeRecord(kind, req.body);
    if (!payload) return res.status(400).json({ error: validationError || GENERIC_ERROR });

    if (kind === 'sender') {
      const clash = rows.find(
        (row) => row.id !== current.id && isSameSender(row.payload, payload)
      );
      if (clash) {
        return res.status(409).json({
          error: 'Another saved sender with the same company and PIN already exists.',
          existing: toRecord(clash),
        });
      }
    }

    if (kind === 'client' && !('weightBillingCycleDay' in payload) && current.payload?.weightBillingCycleDay) {
      payload.weightBillingCycleDay = current.payload.weightBillingCycleDay;
    }
    const nextPayload =
      current.payload?.legacyId !== undefined
        ? { ...payload, legacyId: current.payload.legacyId }
        : payload;

    const { data, error } = await supabase
      .from('business_records')
      .update({ payload: nextPayload })
      .eq('id', current.id)
      .eq('workspace_id', access.workspace.id)
      .select('id, payload')
      .single();
    if (error) throw error;
    return res.status(200).json(toRecord(data));
  } catch (error) {
    console.error(`Error updating ${kind} record:`, error);
    return res.status(error.statusCode || 500).json({ error: `Unable to update ${kind} record` });
  }
}
