import ExcelJS from 'exceljs';

import {
  apiError,
  requireObject,
  requireUuid,
  withMisWorkspace,
} from '../../../../../lib/misApi';
import { toInvoiceDetail } from '../../../../../lib/misBillingApi';
import { ZONES } from '../../../../../lib/misBilling';
import { CONTRACT_ZONES } from '../../../../../lib/misContractZones.mjs';

const zoneLabel = Object.fromEntries(
  [...ZONES, ...CONTRACT_ZONES].map(({ key, label }) => [
    key,
    label,
  ])
);

async function loadInvoice(supabase, workspaceId, id) {
  const { data: invoice, error } = await supabase
    .from('mis_invoices')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  if (!invoice) throw apiError(404, 'Invoice not found.');

  const { data: lines, error: lineError } = await supabase
    .from('mis_invoice_lines')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('invoice_id', id)
    .order('line_no', { ascending: true })
    .limit(2000);

  if (lineError) throw lineError;

  return toInvoiceDetail(invoice, lines);
}

async function sendExcel(res, invoice) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Invoice');

  sheet.columns = [
    { header: '#', key: 'n', width: 6 },
    { header: 'Consignment No.', key: 'cn', width: 22 },
    { header: 'Booking Date', key: 'date', width: 14 },
    { header: 'Recipient', key: 'recipient', width: 28 },
    { header: 'Destination', key: 'dest', width: 24 },
    { header: 'Pincode', key: 'pin', width: 10 },
    { header: 'Zone', key: 'zone', width: 22 },
    { header: 'Weight (kg)', key: 'wt', width: 12 },
    { header: 'Freight (INR)', key: 'freight', width: 14 },
    { header: 'ODA (INR)', key: 'oda', width: 12 },
    { header: 'Risk surcharge (INR)', key: 'risk', width: 16 },
    { header: 'Misc (INR)', key: 'misc', width: 12 },
    { header: 'Total (INR)', key: 'total', width: 14 },
    { header: 'Reference No.', key: 'reference', width: 18 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE7EAEE' },
    };
  });

  for (const line of invoice.lines) {
    sheet.addRow({
      n: line.lineNo,
      cn: line.consignmentNo,
      date: line.bookingDate,
      recipient: line.recipientName,
      dest: line.destinationCity,
      pin: line.destinationPincode,
      zone: zoneLabel[line.zone] || line.zone,
      wt: line.weightKg,
      freight: line.freight,
      oda: line.oda,
      risk: line.riskSurcharge,
      misc: line.misc,
      total: line.freight + line.oda + line.riskSurcharge + line.misc,
      reference: line.referenceNo,
    });
  }

  const last = invoice.lines.length + 1;
  const money = '#,##0.00';

  ['freight', 'oda', 'risk', 'misc', 'total'].forEach((key) => { sheet.getColumn(key).numFmt = money; });

  const summary = [
    ['Freight total', invoice.freightTotal],
    ['ODA + RS + Misc', invoice.otherChargesTotal],
    [`Fuel surcharge (${invoice.fuelSurchargePct}%)`, invoice.fuelSurcharge],
    ['Taxable value', invoice.taxableValue],
    ...(invoice.supplyType === 'inter'
      ? [[`IGST (${invoice.gstRate}%)`, invoice.igst]]
      : [
          [`CGST (${invoice.gstRate / 2}%)`, invoice.cgst],
          [`SGST (${invoice.gstRate / 2}%)`, invoice.sgst],
        ]),
    ['Round off', invoice.roundOff],
    ['Invoice total', invoice.total],
  ];

  sheet.addRow([]);

  summary.forEach(([label, value], index) => {
    const row = sheet.addRow([]);
    row.getCell(10).value = label;
    row.getCell(11).value = value;
    row.getCell(11).numFmt = money;

    if (index === summary.length - 1) row.font = { bold: true };
  });

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: `K${last}` };

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const safeNo = invoice.invoiceNo.replace(/[^A-Za-z0-9-]+/g, '-');

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Invoice-${safeNo}.xlsx"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');

  return res.status(200).send(buffer);
}

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { workspaceId, supabase }) => {
    const id = requireUuid(req.query.id, 'Invoice');

    if (req.method === 'GET') {
      const invoice = await loadInvoice(supabase, workspaceId, id);

      if (req.query.format === 'xlsx') return sendExcel(res, invoice);

      return res.status(200).json({ invoice });
    }

    const body = requireObject(req.body);

    if (body.action !== 'cancel') {
      throw apiError(400, 'Unsupported action.');
    }

    const { data, error } = await supabase.rpc('cancel_mis_invoice', {
      p_workspace_id: workspaceId,
      p_invoice_id: id,
    });

    if (error) throw error;

    if (!data) {
      throw apiError(409, 'This invoice is already cancelled or does not exist.');
    }

    return res.status(200).json({
      invoice: await loadInvoice(supabase, workspaceId, id),
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '8kb' } } };
