import { SB_TYPES, SLI_DOCS, buildPackingListDefaults } from "../../utils/exportDocuments";
import { getCarrier } from "../../data/carriers";

const F = (k, label, o = {}) => ({ k, label, ...o });

export const packingFields = [
  F('invoiceNo', 'Invoice no'), F('invoiceDate', 'Invoice date'),
  F('buyersOrder', "Buyer's order no. & date"), F('otherRef', 'Other reference(s)'),
  F('iec', 'IEC code'), F('ad', 'AD code'), F('buyerOther', 'Buyer (if other than consignee)'),
  F('exporterBlock', 'Exporter (name + address lines)', { rows: 4, wide: true }),
  F('exporterZip', 'Exporter zip'), F('exporterCountry', 'Exporter country'),
  F('exporterContact', 'Exporter contact person'), F('exporterTel', 'Exporter tel'),
  F('exporterEmail', 'Exporter e-mail'),
  F('consigneeBlock', 'Consignee (name + address lines)', { rows: 5, wide: true }),
  F('consigneeZip', 'Consignee zip'), F('consigneeCountry', 'Consignee country'),
  F('consigneeContact', 'Consignee contact person'), F('consigneeTel', 'Consignee tel'),
  F('consigneeEmail', 'Consignee e-mail'),
  F('originCountry', 'Country of origin'), F('destCountry', 'Country of final destination'),
  F('preCarriage', 'Pre-carriage by'), F('placeOfReceipt', 'Place of receipt'),
  F('vessel', 'Vessel / flight'), F('portLoading', 'Port of loading'),
  F('portDischarge', 'Port of discharge'), F('finalDest', 'Final destination'),
  F('termsDelivery', 'Terms of delivery'), F('paymentTerms', 'Payment terms'),
  F('marks', 'Marks & no. of packages'),
  F('goodsDesc', 'Descriptions (one per line)', { rows: 3 }),
  F('goodsQty', 'Quantities (one per line)', { rows: 3 }),
  F('goodsRemarks', 'Remarks / amounts (one per line)', { rows: 3 }),
  F('totalRemark', 'Total'),
  F('netWt', 'Net weight (KGS)'), F('grsWt', 'Gross weight (KGS)'), F('dimWt', 'Dimensional weight'),
  F('exporterName', 'Signatory company'),
  F('declaration', 'Declaration', { rows: 2, wide: true }),
];

export const sliFields = [
  F('shipper', 'Shipper name'), F('consignee', 'Consignee name'),
  F('invoiceNo', 'Invoice no'), F('invoiceDate', 'Invoice date'),
  F('awb', 'Air waybill number (AWB)'), F('iec', 'IE code'), F('branch', 'IEC branch code'),
  F('pan', 'PAN'), F('gstin', 'GSTIN cell'),
  F('igstA', 'IGST option A'), F('igstB', 'IGST option B (LUT)'),
  F('igstC', 'IGST option C', { rows: 4 }),
  F('adCode', 'Bank AD code'), F('incoterms', 'Incoterms'), F('nature', 'Nature of payment'),
  F('fob', 'FOB value'), F('freight', 'Freight'), F('insurance', 'Insurance'),
  F('commission', 'Commission'), F('discount', 'Discount'), F('packing', 'Packing charges'),
  F('pkgs', 'No. of packages'), F('net', 'Net wt (KGS)'), F('gross', 'Gross wt (KGS)'),
  F('state', 'State of origin'), F('district', 'District of origin'),
  F('pta', 'Export under PTA/FTA', { wide: true }),
  F('special', 'Special instructions', { rows: 2, wide: true }),
  ...SB_TYPES.map(([l, label]) => F(`sb${l}`, `Shipping bill ${l}) ${label}`)),
  ...SLI_DOCS.map(([k, label]) => F(`tick_${k}`, label, { check: true })),
];

export const annexureFields = [
  F('shippingBill', 'Shipping bill no. & date'),
  F('invoiceRef', 'Invoice no. & date'),
  F('nature', 'Nature of transaction', { options: ['Sale', 'Sale on consignment', 'Gift', 'Sample', 'Other'] }),
  F('valuationRule', 'Method of valuation', { options: ['', 'Rule 3', 'Rule 4', 'Rule 5', 'Rule 6'] }),
  F('related', 'Seller and buyer related?', { options: ['No', 'Yes'] }),
  F('influenced', 'Relationship influenced price?', { options: ['No', 'Yes'] }),
  F('termsPayment', 'Terms of payment'), F('termsDelivery', 'Terms of delivery'),
  F('previousExport', 'Previous export (SB no. & date)'), F('otherInfo', 'Other information'),
  F('place', 'Place'), F('date', 'Date'),
  F('company', 'Company name'), F('designation', 'Designation'),
];

export const scometFields = [
  F('toBlock', 'Addressee', { rows: 4, wide: true }),
  F('invoiceRef', 'Invoice reference', { wide: true }),
  F('body', 'Letter text (blank line = new paragraph)', { rows: 12, wide: true }),
  F('company', 'Company name'),
];

export const selfDeclFields = [
  F('date', 'Date'), F('awbNo', 'AWB No'),
  F('recipientName', 'Recipient Name'), F('recipientCountry', 'Destination Country'),
  F('shipperName', 'Shipper Name', { wide: true }), F('shipperAddress', 'Shipper Address', { rows: 3, wide: true }),
  F('shipperMobile', 'Shipper Mobile'), F('aadharNo', 'Aadhaar No'),
  F('recipientAddress', 'Recipient Address', { rows: 3, wide: true }),
  F('recipientCity', 'Recipient City'), F('recipientMobile', 'Recipient Mobile'),
  F('carrierName', 'Courier (addressee)', { wide: true }),
];

export const indemnityFields = [
  F('date', 'Date'), F('companyName', 'Company Name', { wide: true }),
  F('awbNo', 'AWB No'), F('contents', 'Contents', { rows: 3, wide: true }),
  F('carrierName', 'Courier (addressee)', { wide: true }),
];

export const nonHazardousFields = [
  F('date', 'Date'),
  F('place', 'Place'),

  F('unIdNumber', 'UN / ID number', {
    rows: 2,
  }),

  F('quantityPerPackage', 'Quantity per package'),
  F('packageCount', 'Total number of packages'),

  F('goodsDescription', 'Proper description of goods', {
    rows: 5,
    wide: true,
  }),

  F('netWeight', 'Net weight, including unit'),
  F('grossWeight', 'Gross weight, including unit'),

  F('consignorBlock', 'Consignor name and address', {
    rows: 5,
    wide: true,
  }),

  F('consigneeBlock', 'Consignee name and address', {
    rows: 5,
    wide: true,
  }),

  F('signatoryName', 'Signatory name'),
  F('designation', 'Signatory designation'),

  F('certificationText', 'Certification text', {
    rows: 7,
    wide: true,
  }),

  F('competencyNote', 'Signatory competency note', {
    rows: 4,
    wide: true,
  }),

  F('warningText', 'Warning', {
    rows: 3,
    wide: true,
  }),

  F('copiesNote', 'Copies / filing instructions', {
    rows: 4,
    wide: true,
  }),
];

export const exportAuthorityFields = [
  F('date', 'Date'),

  F('toBlock', 'Addressee', {
    rows: 5,
    wide: true,
  }),

  F('subject', 'Subject', {
    wide: true,
  }),

  F('authorizerName', 'Authorizing person / signatory name'),
  F('designation', 'Designation'),

  F('companyName', 'Company / shipper name', {
    wide: true,
  }),

  F('courierName', 'Authorized courier', {
    wide: true,
  }),

  F('consignmentScope', 'Consignment scope / reference', {
    wide: true,
  }),

  F('responsibilityText', 'Responsibility declaration', {
    rows: 6,
    wide: true,
  }),
];

const extraDocDate = (value) => {
  if (!value) {
    return new Date().toLocaleDateString('en-GB');
  }

  // Preserve the calendar date of ISO-style invoice dates.
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);

  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleDateString('en-GB');
};

const weightWithUnit = (value) => {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  // Packing-list defaults expose these values in KGS.
  return `${value} KGS`;
};

export const buildNonHazardousDefaults = (data = {}) => {
  const packing = buildPackingListDefaults(data) || {};

  const goodsDescription = (data.items || [])
    .map((item) => item.description || '')
    .filter(Boolean)
    .join('\n');

  return {
    date: extraDocDate(data.invoiceDate),
    place: data.consignorDetails?.city || '',

    // Do not automatically classify the shipment or assume package counts.
    unIdNumber: '',
    quantityPerPackage: '',
    packageCount: '',

    goodsDescription: goodsDescription || packing.goodsDesc || '',

    netWeight: weightWithUnit(packing.netWt),
    grossWeight: weightWithUnit(packing.grsWt),

    consignorBlock: packing.exporterBlock || '',
    consigneeBlock: packing.consigneeBlock || '',

    signatoryName: '',
    designation: '',

    certificationText:
      'This is to certify that the articles / substances in this shipment ' +
      'are properly described by name. They are not listed in the forbidden ' +
      'list in the current edition of the IATA Dangerous Goods Regulations ' +
      '(DGR) or the alphabetical list of dangerous goods, and do not ' +
      'correspond to any hazard classes appearing in DGR Section 3, ' +
      'Classification of Dangerous Goods. They are not known to be ' +
      'dangerous, i.e. not restricted. Furthermore, the shipper confirms ' +
      'that the goods are in proper condition for transportation on a ' +
      'passenger-carrying aircraft. (DGR 8.1.23.)',

    competencyNote:
      'Note: The undersigned has read and understood the procedures ' +
      'listed by IATA and ICAO in the DGR manual and is technically ' +
      'competent to classify and certify the goods tendered for ' +
      'transportation. The signature requirement should conform to 8.1.4.1.',

    warningText:
      'Warning: The courier does not carry any commodity / item which ' +
      'falls under the purview of the IATA DGR manual. Any misdeclaration ' +
      'will be subject to legal penalties.',

    copiesNote:
      'Note: 3 original copies of the shipper’s declaration are required ' +
      'on the shipper’s letterhead.\n\n' +
      'One copy of the shipper’s certification for non-hazardous cargo, ' +
      'with the Air Waybill, Invoice and MSDS report, is to be filed at ' +
      'the origin station / express center; one with the origin gateway; ' +
      'and one accompanying the shipment.',
  };
};

export const buildExportAuthorityDefaults = (data = {}) => {
  const packing = buildPackingListDefaults(data) || {};

  return {
    date: extraDocDate(data.invoiceDate),

    toBlock:
      'To\n' +
      'Deputy Commissioner of Customs\n' +
      'Export Courier Cell\n' +
      'EICI Terminal, Mumbai',

    subject: 'Authority Letter to Clear the Export Consignment',

    // Enter the actual person signing; do not assume the company is a person.
    authorizerName: '',
    designation: '',

    companyName:
      data.consignorDetails?.company ||
      packing.exporterName ||
      '',

    // Follows the courier chosen on the invoice.
    courierName: getCarrier(data).displayName,

    consignmentScope: 'all export consignments',

    responsibilityText:
      'We further undertake that we are directly responsible if anything ' +
      'is found contrary to or objectionable against the particulars ' +
      'mentioned in the invoice or the declaration made by the courier ' +
      'at the time of clearing our consignment, under the Customs Act, ' +
      '1962, or any other law for the time being in force.',
  };
};

export const kycAuthorizationFields = [
  F('date', 'Date'),

  F('toBlock', 'Addressee', {
    rows: 4,
    wide: true,
  }),

  F('courierName', 'Authorized courier company', {
    wide: true,
  }),

  F('companyName', 'Company / shipper name', {
    wide: true,
  }),

  F('signatoryName', 'Authorized signatory name'),
  F('designation', 'Designation'),

  F('registeredIec', 'IEC number — GST-registered entity'),
  F('nonRegisteredIec', 'IEC number — exempt / non-registered entity'),

  F('tick_passport', 'Individual: Passport copy', {
    check: true,
  }),

  F('tick_aadhaar', 'Individual: Aadhaar copy', {
    check: true,
  }),

  F('tick_individualPan', 'Individual: PAN copy', {
    check: true,
  }),

  F('tick_gstin', 'GST-registered entity: GSTIN copy', {
    check: true,
  }),

  F('tick_registeredIec', 'GST-registered entity: IEC copy', {
    check: true,
  }),

  F('tick_nonRegisteredPan', 'Non-registered entity: PAN copy', {
    check: true,
  }),

  F('tick_nonRegisteredIec', 'Non-registered entity: IEC copy', {
    check: true,
  }),

  F('tick_uin', 'Embassy / Government entity: UIN copy', {
    check: true,
  }),

  F('authorizationText', 'Authorization clauses', {
    rows: 12,
    wide: true,
  }),

  F('validityText', 'Authorization validity', {
    rows: 5,
    wide: true,
  }),

  F('responsibilityText', 'Responsibility undertaking', {
    rows: 5,
    wide: true,
  }),

  F('iecNote', 'IEC / address-matching note', {
    rows: 3,
    wide: true,
  }),

  F('verificationText', 'KYC verification declaration', {
    rows: 3,
    wide: true,
  }),
];

export const buildKycAuthorizationDefaults = (data = {}) => {
  const consignor = data.consignorDetails || {};
  const packing = buildPackingListDefaults(data) || {};

  return {
    date: extraDocDate(data.invoiceDate),

    toBlock:
      'To,\n' +
      'The Deputy Commissioner of Customs\n' +
      'Courier Cell Sahar,\n' +
      'Mumbai 400 099',

    // Follows the courier chosen on the invoice.
    courierName: getCarrier(data).displayName,

    companyName: consignor.company || packing.exporterName || '',
    signatoryName: '',
    designation: '',

    registeredIec: packing.iec || '',
    nonRegisteredIec: packing.iec || '',

    // Do not assume any KYC documents are actually enclosed.
    tick_passport: false,
    tick_aadhaar: false,
    tick_individualPan: false,
    tick_gstin: false,
    tick_registeredIec: false,
    tick_nonRegisteredPan: false,
    tick_nonRegisteredIec: false,
    tick_uin: false,

    authorizationText:
      '1) Act as our authorized courier and/or agent to do all necessary ' +
      'acts on our behalf for customs clearance, including filing of ' +
      'documents, declarations and Bills of Entry / Shipping Bills for ' +
      'clearance of all import and export shipments consigned to or by ' +
      'us from time to time through the courier, express or formal ' +
      'customs clearance mode.\n\n' +

      '2) File documents for import or export customs clearance of ' +
      'shipments based on the declaration and information regarding ' +
      'the shipments provided to the said courier company by us or, ' +
      'in the absence of the same, the information for import shipments ' +
      'provided to the said courier company by the consignors for ' +
      'delivery in India.\n\n' +

      'a) Act in the capacity of transporter of goods and generate ' +
      'E-Way Bill 01 Part A as per allowed provisions of E-Way Bill ' +
      'Rules for shipments of landed value greater than INR 50,000.\n\n' +

      'i) Part A comprising details of GSTIN of recipient, place of ' +
      'delivery (PIN Code), invoice or challan number and date, value ' +
      'of goods, HSN code, transport document number (Airway Bill ' +
      'Number) and reasons for transportation.\n\n' +

      'ii) Part B comprising transporter details (vehicle number).',

    validityText:
      'This authorization shall remain valid until revoked in writing ' +
      'and acknowledged by the said courier company in writing and ' +
      'shall cover all our shipments sent by or addressed to our ' +
      'various offices / branches in India. This authorization may be ' +
      'produced and presented before any customs station in India as ' +
      'a formal authorization to your company for customs clearance ' +
      'of our shipments by you or your authorized agents.',

    responsibilityText:
      'We / I undertake to pay all demands of differential duties and ' +
      'penalties subsequently made by the customs authorities as a ' +
      'sequel to these transactions. We further undertake that we are ' +
      'directly responsible if anything is found contrary / objectionable ' +
      'under the Customs Act, 1962, or any other law for the time being ' +
      'in force, in relation to our declaration made by the said courier ' +
      'company at the time of clearing our consignment.',

    iecNote:
      'IEC number is mandatory to file shipment for clearance. The ' +
      'name / branch address of the company as on the invoice should ' +
      'match that on the shipping documents accompanying the shipment.',

    verificationText:
      'We / I duly declare that the above documents are true copies ' +
      'and verifiable with the original KYC documents if called upon ' +
      'by customs / government authorities.',
  };
};

/* =============== REGISTRY =============== */
