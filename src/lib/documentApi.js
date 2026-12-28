import { getSupabaseAdmin } from './supabaseAdmin';
import { requireWorkspace } from './apiAuth';
import { getInternationalInvoiceValidationError } from './internationalInvoiceValidation';

const TABLE = 'documents';

const documentConfig = {
  challan: {
    label: 'Challan',
    number: (data) => data.challanNo,
    date: (data) => data.date,
    party: (data) => data.receiverDetails?.name,
    isValid: (data) =>
      Boolean(data.receiverDetails?.name && data.items?.length),
  },
  international_invoice: {
    label: 'Invoice',
    uniqueNumber: true,
    number: (data) => data.invoiceNo,
    date: (data) => data.invoiceDate,
    party: (data) => data.consigneeDetails?.name,
    validationError: getInternationalInvoiceValidationError,
  },
  weight_sheet: {
    label: 'Weight sheet',
    number: (data) => data.sheetNo,
    date: (data) => data.date,
    party: (data) => data.location,
    isValid: (data) =>
      Boolean(
        data.sheetNo &&
          String(data.location || '').trim() &&
          Array.isArray(data.rows) &&
          data.rows.length
      ),
  },
  quotation: {
    label: 'Quotation',
    number: (data) => data.quotationNo,
    date: (data) => data.date,
    party: (data) => data.toCompany,
    isValid: (data) =>
      Boolean(
        data.quotationNo &&
          String(data.toCompany || '').trim() &&
          Array.isArray(data.rateSections) &&
          data.rateSections.length
      ),
  },
  insurance_declaration: {
    label: 'Insurance declaration',
    number: (data) => data.declarationNo,
    date: (data) => data.declarationDate,
    party: (data) => data.customerName,
    isValid: (data) =>
      Boolean(
        data.declarationNo &&
          data.declarationDate &&
          String(data.customerName || '').trim() &&
          String(data.cnoteNo || '').trim() &&
          ['insured', 'not_insured'].includes(data.insuranceStatus) &&
          Array.isArray(data.goods) &&
          data.goods.length
      ),
  },
};

const recordColumns =
  'id, document_number, document_date, party_name, payload, created_at, updated_at';

function toDocument(row) {
  return {
    ...row.payload,
    id: row.id,
    createdAt: row.created_at,
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
  };
}

function toPayload(data) {
  const { id, createdAt, updatedAt, ...payload } = data;
  return payload;
}

function toRow(kind, data, workspaceId) {
  const config = documentConfig[kind];
  return {
    workspace_id: workspaceId,
    kind,
    document_number: String(config.number(data)),
    document_date: config.date(data) || null,
    party_name: String(config.party(data)),
    payload: toPayload(data),
  };
}

/** True when another document of this kind already uses the number. */
async function numberIsTaken(supabase, workspaceId, kind, number, excludeId = null) {
  let query = supabase
    .from(TABLE)
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('kind', kind)
    .eq('document_number', number)
    .limit(1);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query;
  if (error) throw error;
  return data.length > 0;
}

function duplicateNumber(res, config, number) {
  return res.status(409).json({
    error: `${config.label} number ${number} is already used. Pick another number.`,
    code: 'DUPLICATE_NUMBER',
  });
}

function reportError(res, action, error) {
  console.error(`Error ${action}:`, error);
  if (error.code === 'P0001' && error.message === 'DOCUMENT_LIMIT_REACHED') {
    return res.status(402).json({
      error: 'Your monthly document limit has been reached. Upgrade your plan to continue.',
      code: 'DOCUMENT_LIMIT_REACHED',
    });
  }
  if (error.code === 'P0001' && error.message === 'SUBSCRIPTION_REQUIRED') {
    return res.status(402).json({
      error: 'Your trial has ended. Choose a plan to create more documents.',
      code: 'SUBSCRIPTION_REQUIRED',
    });
  }
  const status = error.statusCode || 500;
  return res.status(status).json({
    error:
      status === 503
        ? error.message
        : 'Document storage failed. Please try again.',
  });
}

function isReservedNumber(error) {
  return error?.code === '23505' &&
    (error.message === 'DOCUMENT_NUMBER_RESERVED' || error.constraint === 'document_number_reservation');
}

function methodNotAllowed(res, methods) {
  res.setHeader('Allow', methods);
  return res.status(405).json({ error: 'Method not allowed' });
}

function getQueryValue(query, key) {
  const value = query[key];
  return Array.isArray(value) ? value[0] : value;
}

function parsePageNumber(value, fallback, maximum) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

function escapeSearchTerm(value) {
  return String(value || '')
    .slice(0, 100)
    .replace(/[,"\\%_()*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getPaginatedInvoices(req, res, supabase, workspaceId) {
  const rawPage = getQueryValue(req.query, 'page');
  const rawPageSize = getQueryValue(req.query, 'pageSize');
  if (
    (rawPage !== undefined &&
      (!/^\d+$/.test(String(rawPage)) || Number(rawPage) < 1)) ||
    (rawPageSize !== undefined &&
      (!/^\d+$/.test(String(rawPageSize)) || Number(rawPageSize) < 1))
  ) {
    return res.status(400).json({ error: 'Page and page size must be positive integers.' });
  }
  const page = parsePageNumber(rawPage, 1, 1000000);
  const pageSize = parsePageNumber(rawPageSize, 10, 100);
  const search = escapeSearchTerm(getQueryValue(req.query, 'search'));
  const country = String(getQueryValue(req.query, 'country') || '').trim().slice(0, 100);
  const sort = String(getQueryValue(req.query, 'sort') || 'newest');

  let query = supabase
    .from(TABLE)
    .select(recordColumns, { count: 'exact' })
    .eq('workspace_id', workspaceId)
    .eq('kind', 'international_invoice');

  if (search) {
    const pattern = `%${search}%`;
    query = query.or([
      `document_number.ilike.${pattern}`,
      `party_name.ilike.${pattern}`,
      `payload->consigneeDetails->>company.ilike.${pattern}`,
      `payload->consigneeDetails->>country.ilike.${pattern}`,
    ].join(','));
  }
  if (country) {
    query = query.filter('payload->consigneeDetails->>country', 'eq', country);
  }

  const sortColumns = {
    oldest: { column: 'document_date', ascending: true },
    number: { column: 'document_number', ascending: true },
    recipient: { column: 'party_name', ascending: true },
    newest: { column: 'document_date', ascending: false },
  };
  const order = sortColumns[sort] || sortColumns.newest;
  const start = (page - 1) * pageSize;
  const { data, error, count } = await query
    .order(order.column, { ascending: order.ascending })
    .order('created_at', { ascending: false })
    .range(start, start + pageSize - 1);

  if (error) throw error;

  const total = count || 0;
  return res.status(200).json({
    invoices: data.map(toDocument),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  });
}

export async function handleDocumentCollection(req, res, kind) {
  const config = documentConfig[kind];

  if (req.method !== 'GET' && req.method !== 'POST') {
    return methodNotAllowed(res, 'GET, POST');
  }

  try {
    const access = await requireWorkspace(req, res);
    if (!access) return;

    const supabase = getSupabaseAdmin();

    if (req.method === 'GET') {
      const hasPaginationParams = [
        'page',
        'pageSize',
        'search',
        'country',
        'sort',
      ].some((key) => getQueryValue(req.query, key) !== undefined);
      if (kind === 'international_invoice' && hasPaginationParams) {
        return await getPaginatedInvoices(req, res, supabase, access.workspace.id);
      }

      const { data, error } = await supabase
        .from(TABLE)
        .select(recordColumns)
        .eq('workspace_id', access.workspace.id)
        .eq('kind', kind)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.status(200).json(data.map(toDocument));
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invoice data is required.' });
    }
    const validationError = config.validationError
      ? config.validationError(body)
      : config.isValid(body)
        ? ''
        : 'Missing required fields';
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const row = toRow(kind, body, access.workspace.id);
    if (
      config.uniqueNumber &&
      (await numberIsTaken(supabase, row.workspace_id, kind, row.document_number))
    ) {
      return duplicateNumber(res, config, row.document_number);
    }

    const { data, error } = await supabase.rpc('create_workspace_document', {
      target_workspace_id: row.workspace_id,
      target_kind: row.kind,
      target_document_number: row.document_number,
      target_document_date: row.document_date,
      target_party_name: row.party_name,
      target_payload: row.payload,
    });

    if (isReservedNumber(error)) return duplicateNumber(res, config, row.document_number);
    if (error) throw error;
    return res.status(201).json(toDocument(Array.isArray(data) ? data[0] : data));
  } catch (error) {
    return reportError(res, `handling ${config.label.toLowerCase()} collection`, error);
  }
}

export async function handleDocumentItem(req, res, kind) {
  const config = documentConfig[kind];
  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;

  if (!id) return res.status(400).json({ error: 'Document ID is required' });
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) {
    return methodNotAllowed(res, 'GET, PUT, DELETE');
  }

  try {
    const access = await requireWorkspace(req, res);
    if (!access) return;

    const supabase = getSupabaseAdmin();

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from(TABLE)
        .select(recordColumns)
        .eq('workspace_id', access.workspace.id)
        .eq('kind', kind)
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: `${config.label} not found` });
      return res.status(200).json(toDocument(data));
    }

    if (req.method === 'PUT') {
      const { data: current, error: readError } = await supabase
        .from(TABLE)
        .select(recordColumns)
        .eq('workspace_id', access.workspace.id)
        .eq('kind', kind)
        .eq('id', id)
        .maybeSingle();

      if (readError) throw readError;
      if (!current) return res.status(404).json({ error: `${config.label} not found` });

      const body = req.body;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Document data is required' });
      }

      const updatedDocument = { ...current.payload, ...body };
      if (kind === 'challan') updatedDocument.challanNo = current.document_number;
      const validationError = config.validationError
        ? config.validationError(updatedDocument)
        : config.isValid(updatedDocument)
          ? ''
          : 'Missing required fields';
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const nextRow = toRow(kind, updatedDocument, access.workspace.id);
      // only when the number was changed, so old duplicates stay editable
      if (
        config.uniqueNumber &&
        nextRow.document_number !== current.document_number &&
        (await numberIsTaken(supabase, access.workspace.id, kind, nextRow.document_number, id))
      ) {
        return duplicateNumber(res, config, nextRow.document_number);
      }

      const { data, error } = await supabase
        .from(TABLE)
        .update({
          ...nextRow,
          updated_at: new Date().toISOString(),
        })
        .eq('workspace_id', access.workspace.id)
        .eq('kind', kind)
        .eq('id', id)
        .select(recordColumns)
        .single();

      if (isReservedNumber(error)) return duplicateNumber(res, config, nextRow.document_number);
      if (error) throw error;
      return res.status(200).json(toDocument(data));
    }

    const { data, error } = await supabase
      .from(TABLE)
      .delete()
      .eq('workspace_id', access.workspace.id)
      .eq('kind', kind)
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: `${config.label} not found` });
    return res.status(200).json({ message: `${config.label} deleted` });
  } catch (error) {
    return reportError(res, `handling ${config.label.toLowerCase()} item`, error);
  }
}
