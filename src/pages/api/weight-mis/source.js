import { apiError, withMisWorkspace } from '../../../lib/misApi';
import { billingPeriod } from '../../../utils/weightBillingPeriods.mjs';
import { computeRow, VOLUMETRIC_DIVISOR, DEFAULT_MIN_CHARGEABLE, DEFAULT_RATE_PER_KG } from '../../../utils/weightSheet';

export default withMisWorkspace(['GET', 'PUT'], async (req, res, { workspaceId, supabase }) => {
  const clientId = req.method === 'GET' ? req.query.clientId : req.body?.clientId;
  if (typeof clientId !== 'string' || !clientId || clientId.length > 100) {
    throw apiError(400, 'Select a client.');
  }
  const { data: clients, error: clientError } = await supabase.from('business_records')
    .select('id,payload').eq('workspace_id', workspaceId).eq('kind', 'client');
  if (clientError) throw clientError;
  const client = clients.find((row) => String(row.payload?.legacyId ?? row.id) === clientId);
  if (!client) throw apiError(404, 'Client not found.');

  if (req.method === 'PUT') {
    const day = Number(req.body?.day);
    if (!Number.isInteger(day) || day < 1 || day > 31) throw apiError(400, 'Choose a billing day from 1 to 31.');
    const { error } = await supabase.from('business_records')
      .update({ payload: { ...client.payload, weightBillingCycleDay: String(day) } })
      .eq('workspace_id', workspaceId).eq('id', client.id);
    if (error) throw error;
    return res.status(200).json({ day });
  }

  const day = Number(client.payload?.weightBillingCycleDay);
  if (!Number.isInteger(day) || day < 1 || day > 31) throw apiError(400, 'Set the client billing day first.');
  let period;
  try { period = billingPeriod(req.query.month, day); }
  catch (error) { throw apiError(400, error.message); }
  const { data, error } = await supabase.from('documents').select('id,payload,document_date')
    .eq('workspace_id', workspaceId).eq('kind', 'weight_sheet')
    .filter('payload->>clientId', 'eq', clientId)
    .gte('document_date', period.start).lt('document_date', period.end)
    .order('document_date').order('id').limit(101);
  if (error) throw error;
  if (data.length > 100) throw apiError(400, 'This period contains more than 100 sheets. The report limit is 100 sheets.');
  const sheets = data.map(({ payload: p }) => {
    const min = p.minCharge === '' || p.minCharge == null ? DEFAULT_MIN_CHARGEABLE : p.minCharge;
    return {
      location: p.location || '', client: client.payload.name, date: p.date, tracking: p.tracking || '',
      divisor: VOLUMETRIC_DIVISOR, minimum: min,
      rate: p.ratePerKg === '' || p.ratePerKg == null ? DEFAULT_RATE_PER_KG : p.ratePerKg,
      source: p.sheetNo || '', page: 1, roundChargeable: true,
      rows: (p.rows || []).map((row) => ({ ...row, chargeable: row.chargeable === '' || row.chargeable == null
        ? '' : computeRow(row, min).chargeable ?? '' })),
    };
  });
  return res.status(200).json({ period, day, sheets, clientName: client.payload.name });
});
