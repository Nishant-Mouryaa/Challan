import {
  apiError,
  isUuid,
  optionalDate,
  positiveInteger,
  requireObject,
  withMisWorkspace,
} from '../../../../../lib/misApi';
import {
  buildInvoiceDraft,
  toInvoiceSummary,
  applyInvoiceLineEdits,
} from '../../../../../lib/misBillingApi';
import { computeTotals, fromPaise } from '../../../../../lib/misBilling';

const SUMMARY_COLUMNS =
  'id, client_id, invoice_no, invoice_date, period_from, period_to, status, ' +
  'bill_to, consignment_count, total, created_at';

// Invoice date is "today" in India, whatever the server clock says.
const todayInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );

// The invoice date is chosen by the person, but it can never be in the
// future, and a bill cannot be dated before the period it bills for ends.
function resolveInvoiceDate(value, periodTo) {
  const today = todayInIndia();
  const date = optionalDate(value, 'Invoice date') || today;

  if (date > today) {
    throw apiError(400, 'The invoice date cannot be in the future.');
  }

  if (periodTo && date < periodTo) {
    throw apiError(
      400,
      'The invoice date cannot be before the end of the billing period.'
    );
  }

  return date;
}

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      const page = positiveInteger(req.query.page, 'Page', 1, 100000);
      const pageSize = positiveInteger(req.query.pageSize, 'Page size', 50, 200);
      const offset = (page - 1) * pageSize;

      let query = supabase
        .from('mis_invoices')
        .select(SUMMARY_COLUMNS, { count: 'exact' })
        .eq('workspace_id', workspaceId);

      if (req.query.clientId) {
        if (!isUuid(req.query.clientId)) throw apiError(400, 'Client is invalid.');
        query = query.eq('client_id', req.query.clientId);
      }

      const { data, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      return res.status(200).json({
        invoices: data.map(toInvoiceSummary),
        pagination: {
          page,
          pageSize,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / pageSize),
        },
      });
    }

    const body = requireObject(req.body);
    const from = optionalDate(body.from, 'Start date');
    const to = optionalDate(body.to, 'End date');

    const draft = await buildInvoiceDraft(supabase, workspaceId, {
      clientId: body.clientId,
      from,
      to,
      excludeIds: Array.isArray(body.excludeIds) ? body.excludeIds : [],
      manualLines: Array.isArray(body.manualLines) ? body.manualLines : [],
    });

    if (!draft.lines.length) {
      throw apiError(
        400,
        'There is nothing to bill for this client and date range.'
      );
    }

    const invoiceDate = resolveInvoiceDate(body.invoiceDate, to);

    const { settings, card, client } = draft;
    const finalLines = applyInvoiceLineEdits(draft, body.lines);
    const totals = computeTotals(finalLines, {
      fuelPct: draft.fuelPct,
      gstRate: settings.gst_rate,
      supplyType: draft.supplyType,
    });

    const header = {
      supplyType: draft.supplyType,
      freightTotal: fromPaise(totals.freight),
      otherChargesTotal: fromPaise(totals.otherCharges),
      fuelSurchargePct: draft.fuelPct,
      fuelSurcharge: fromPaise(totals.fuel),
      taxableValue: fromPaise(totals.taxable),
      gstRate: Number(settings.gst_rate),
      cgst: fromPaise(totals.cgst),
      sgst: fromPaise(totals.sgst),
      igst: fromPaise(totals.igst),
      roundOff: fromPaise(totals.roundOff),
      total: fromPaise(totals.total),
      seller: {
        name: settings.business_name,
        address: settings.address,
        city: settings.city,
        state: settings.state,
        pincode: settings.pincode,
        gstin: settings.gstin,
        phone: settings.phone,
        email: settings.email,
      },
      billTo: {
        name: card.billing_name || client.name,
        clientCode: card.client_code || '',
        address: card.billing_address,
        state: card.billing_state,
        gstin: card.gstin,
      },
      terms: {
        sacCode: settings.sac_code,
        bankDetails: settings.bank_details,
        notes: settings.terms,
      },
    };

    const lines = finalLines.map((line, index) => ({
      shipmentId: line.shipmentId,
      courierProvider: line.courierProvider,
      sourceType: line.sourceType,
      fuelApplicable: line.fuelApplicable,
      fuelPct: line.fuelPct,
      fuelAmount: fromPaise(line.fuelApplicable ? Math.round((line.freightPaise * draft.fuelPct) / 100) : 0),
      oda: fromPaise(line.odaPaise),
      riskSurcharge: fromPaise(line.riskPaise),
      misc: fromPaise(line.miscPaise),
      referenceNo: line.referenceNo || '',
      lineNo: index + 1,
      consignmentNo: line.consignmentNo,
      bookingDate: line.bookingDate,
      recipientName: line.recipientName,
      destinationCity: line.destinationCity,
      destinationState: line.destinationState,
      destinationPincode: line.destinationPincode,
      weightKg: line.weightKg,
      zone: line.zone,
      freight: fromPaise(line.freightPaise),
      originalSnapshot: { ...draft.lines.find((item) => item.lineKey === line.lineKey) },
      editedSnapshot: { ...line },
    }));

    const { data, error } = await supabase.rpc('create_mis_invoice', {
      p_workspace_id: workspaceId,
      p_client_id: client.id,
      p_invoice_date: invoiceDate,
      p_period_from: from,
      p_period_to: to,
      p_prefix: settings.invoice_prefix,
      p_header: header,
      p_lines: lines,
    });

    if (error?.code === '23505') {
      throw apiError(
        409,
        'Some of these consignments were just billed on another invoice. Preview again.'
      );
    }

    const guard = {
      INVOICE_DATE_IN_FUTURE: 'The invoice date cannot be in the future.',
      INVOICE_DATE_BEFORE_PERIOD_END:
        'The invoice date cannot be before the end of the billing period.',
      TOTAL_MISMATCH:
        'The invoice figures do not add up. Preview the invoice again.',
      TAX_DOES_NOT_MATCH_SUPPLY_TYPE:
        'The tax heads do not match the supply type. Preview the invoice again.',
    };
    const guardKey = Object.keys(guard).find((key) =>
      String(error?.message || '').includes(key)
    );

    if (guardKey) throw apiError(400, guard[guardKey]);

    if (error) throw error;

    return res.status(201).json({
      invoice: { id: data.id, invoiceNo: data.invoiceNo },
      unrated: draft.unrated.length,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '256kb' } } };