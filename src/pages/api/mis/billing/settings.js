import {
  apiError,
  requireObject,
  withMisWorkspace,
} from '../../../../lib/misApi';
import {
  SETTINGS_COLUMNS,
  loadSettings,
} from '../../../../lib/misBillingApi';

const TEXT_FIELDS = {
  businessName: ['business_name', 160],
  address: ['address', 400],
  city: ['city', 80],
  state: ['state', 80],
  pincode: ['pincode', 10],
  gstin: ['gstin', 20],
  phone: ['phone', 30],
  email: ['email', 120],
  originCity: ['origin_city', 80],
  originState: ['origin_state', 80],
  originPincode: ['origin_pincode', 10],
  metroCities: ['metro_cities', 600],
  invoicePrefix: ['invoice_prefix', 12],
  sacCode: ['sac_code', 12],
  bankDetails: ['bank_details', 600],
  terms: ['terms', 1000],
};

function toResponse(row) {
  return {
    businessName: row.business_name,
    address: row.address,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    gstin: row.gstin,
    phone: row.phone,
    email: row.email,
    originCity: row.origin_city,
    originState: row.origin_state,
    originPincode: row.origin_pincode,
    metroCities: row.metro_cities,
    invoicePrefix: row.invoice_prefix,
    sacCode: row.sac_code,
    gstRate: Number(row.gst_rate),
    bankDetails: row.bank_details,
    terms: row.terms,
  };
}

export default withMisWorkspace(
  ['GET', 'PUT'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      const settings = await loadSettings(supabase, workspaceId);

      return res.status(200).json({ settings: toResponse(settings) });
    }

    const body = requireObject(req.body);
    const row = { workspace_id: workspaceId, updated_at: new Date().toISOString() };

    for (const [field, [column, max]] of Object.entries(TEXT_FIELDS)) {
      const value = body[field];

      if (value === undefined) continue;

      if (typeof value !== 'string') {
        throw apiError(400, `${field} must be text.`);
      }

      const text = value.normalize('NFKC').trim();

      if (text.length > max) {
        throw apiError(400, `${field} must not exceed ${max} characters.`);
      }

      row[column] = text;
    }

    if (row.invoice_prefix !== undefined && !/^[A-Za-z0-9-]{1,12}$/.test(row.invoice_prefix)) {
      throw apiError(
        400,
        'Invoice prefix may use letters, numbers and hyphens only (up to 12).'
      );
    }

    if (row.pincode && !/^\d{6}$/.test(row.pincode)) {
      throw apiError(400, 'Pincode must be 6 digits.');
    }

    if (row.origin_pincode && !/^\d{6}$/.test(row.origin_pincode)) {
      throw apiError(400, 'Origin pincode must be 6 digits.');
    }

    if (row.gstin) {
      row.gstin = row.gstin.toUpperCase();

      if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(row.gstin)) {
        throw apiError(400, 'GSTIN is not in a valid format.');
      }
    }

    if (body.gstRate !== undefined) {
      const rate = Number(body.gstRate);

      if (!Number.isFinite(rate) || rate < 0 || rate > 40) {
        throw apiError(400, 'GST rate must be between 0 and 40.');
      }

      row.gst_rate = rate;
    }

    const { data, error } = await supabase
      .from('mis_billing_settings')
      .upsert(row, { onConflict: 'workspace_id' })
      .select(SETTINGS_COLUMNS)
      .single();

    if (error) throw error;

    return res.status(200).json({ settings: toResponse(data) });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };
