import { apiError, requireObject, requireUuid, withMisWorkspace } from '../../../../lib/misApi';
import { parseBlueDartNumber } from '../../../../utils/blueDart.mjs';

const text = (v) => String(v || '').trim().slice(0, 160) || null;
function measure(value, label) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 99999) throw apiError(400, 'Check ' + label + '.');
  return n;
}

export default withMisWorkspace(['POST'], async (req, res, { workspaceId, supabase }) => {
  const { rows } = requireObject(req.body);
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw apiError(400, 'Save between 1 and 100 shipments.');
  const records = rows.map((row) => {
    const number = parseBlueDartNumber(row?.number);
    if (!number) throw apiError(400, 'Check the Blue Dart tracking number.');
    requireUuid(row.clientId, 'Client for ' + number);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.bookingDate || '')) throw apiError(400, 'Add a booking date for ' + number);
    return {
      workspace_id: workspaceId, carrier: 'BLUE_DART', consignment_no: number,
      client_id: row.clientId, booking_date: row.bookingDate, booking_reference: text(row.bookingReference),
      recipient_name: text(row.recipientName), recipient_address: text(row.address),
      recipient_contact_name: text(row.contactName), recipient_contact_phone: text(row.recipientPhone),
      destination_city: text(row.city), destination_state: text(row.state), destination_pincode: text(row.pincode),
      booking_weight_kg: measure(row.weightKg, 'actual weight'),
      length_cm: measure(row.lengthCm, 'length'), width_cm: measure(row.widthCm, 'width'),
      height_cm: measure(row.heightCm, 'height'), current_status: 'Booked',
    };
  });
  const numbers = records.map((r) => r.consignment_no);
  const { data: billed, error: billedError } = await supabase.from('mis_invoice_lines')
    .select('consignment_no').eq('workspace_id', workspaceId).eq('active', true)
    .is('shipment_id', null).in('consignment_no', numbers);
  if (billedError) throw billedError;
  const used = new Set(billed.map((r) => r.consignment_no));
  const fresh = records.filter((r) => !used.has(r.consignment_no));
  let saved = [];
  if (fresh.length) {
    const { data, error } = await supabase.from('mis_shipments')
      .upsert(fresh, { onConflict: 'workspace_id,carrier,consignment_no', ignoreDuplicates: true })
      .select('consignment_no');
    if (error) throw error;
    saved = data.map((r) => r.consignment_no);
  }
  return res.status(200).json({ saved, skipped: numbers.filter((n) => !saved.includes(n)) });
});
