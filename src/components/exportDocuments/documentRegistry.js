import {
  buildCertificateDefaults,
  buildAuthorisationDefaults,
  buildFedExAuthorisationDefaults,
} from "../../utils/exportDocuments";
import { EXTRA_DOCS } from "../extraDocs";
import { PLAIN_MARGINS } from "./printUi";
import { CertificateSheet, AuthorisationSheet, FedExAuthorisationSheet } from "./sheets";

const F = (k, label, options = {}) => ({
  k,
  label,
  ...options,
});

const CERTIFICATE_FIELDS = [
  F('awbNo', 'AWB number'),
  F('mawbNo', 'MAWB number'),

  F('depAirport', 'Departure airport'),
  F('depCountry', 'Departure country'),
  F('destAirport', 'Destination airport'),

  F('invoiceNo', 'Invoice number'),
  F('totalPackages', 'Total packages'),

  F('netWeight', 'Net weight (KGS)'),
  F('grossWeight', 'Gross weight (KGS)'),

  F('signerName', 'Signatory name'),
  F('signerDesignation', 'Designation'),

  F('goods', 'Description of goods', {
    rows: 4,
    wide: true,
  }),

  F('shipper', 'Shipper name and address', {
    rows: 6,
    wide: true,
  }),

  F('consignee', 'Consignee name and address', {
    rows: 6,
    wide: true,
  }),

  F('statement', 'Certification text', {
    rows: 7,
    wide: true,
  }),

  F('footer', 'Footer notes', {
    rows: 6,
    wide: true,
  }),
];

const AUTHORISATION_FIELDS = [
  F('company', 'Company name', {
    wide: true,
  }),

  F('gstin', 'GSTIN'),
  F('signerName', 'Signatory name'),
  F('designation', 'Designation'),
  F('date', 'Date'),
  F('mobile', 'Mobile number'),

  F('body', 'Letter text — blank line starts a new paragraph', {
    rows: 14,
    wide: true,
  }),
];

const FEDEX_AUTHORISATION_FIELDS = [
  ...AUTHORISATION_FIELDS,
  F('individualKycDocuments', 'Individual KYC document options', {
    rows: 4,
    wide: true,
  }),
  F('businessKycDocuments', 'Business KYC document options', {
    rows: 2,
    wide: true,
  }),
];

/* =========================================================
   DOCUMENT REGISTRY
   ========================================================= */

export const CATEGORY_ORDER = [
  'Shipping documents',
  'Authorizations & KYC',
  'Declarations & certificates',
  'Other documents',
];

const DOCUMENT_META = {
  cert: {
    category: 'Declarations & certificates',
    description:
      'Review the non-hazardous cargo certificate and shipment details.',
  },

  letter: {
    category: 'Authorizations & KYC',
    description:
      'Authorize DHL to handle customs clearance for your shipment.',
  },

  fedex_authorization: {
    category: 'Authorizations & KYC',
    description:
      'Editable shipper authorisation and KYC checklist. Confirm document requirements with FedEx before use.',
  },

  packing: {
    category: 'Shipping documents',
    description:
      'Package contents, quantities, weights, and delivery information.',
  },

  sli: {
    category: 'Shipping documents',
    description:
      'DHL shipping instructions, customs information, and declarations.',
  },

  annexure: {
    category: 'Declarations & certificates',
    description:
      'Export value declaration, valuation method, and transaction details.',
  },

  scomet: {
    category: 'Declarations & certificates',
    description:
      'Review the Non-SCOMET declaration for this shipment.',
  },

  self_decl: {
    category: 'Declarations & certificates',
    description:
      'Shipper declaration for medicine shipments and recipient details.',
  },

  indemnity: {
    category: 'Declarations & certificates',
    description:
      'Fragile-shipment indemnity letter and shipment contents.',
  },

  non_hazardous: {
    category: 'Declarations & certificates',
    description:
      'Additional non-hazardous cargo certification format.',
  },

  export_authority: {
    category: 'Authorizations & KYC',
    description:
      'Authorize the selected courier to clear export consignments.',
  },

  kyc_authorization: {
    category: 'Authorizations & KYC',
    description:
      'Courier authorization and the KYC documents enclosed.',
  },
};

export const DOCUMENTS = [
  {
    id: 'cert',
    label: 'Non-Hazardous Certificate',
    file: 'NonHazardous-Certificate',
    build: buildCertificateDefaults,
    fields: CERTIFICATE_FIELDS,
    Sheet: CertificateSheet,
    side: 15,
    margins: PLAIN_MARGINS,
    letterhead: true,
  },

  {
    id: 'letter',
    label: 'DHL Authorisation',
    file: 'DHL-Authorisation',
    build: buildAuthorisationDefaults,
    fields: AUTHORISATION_FIELDS,
    Sheet: AuthorisationSheet,
    side: 25,
    margins: PLAIN_MARGINS,
    letterhead: true,
  },

  {
    id: 'fedex_authorization',
    label: 'FedEx Authorisation',
    file: 'FedEx-Authorisation',
    build: buildFedExAuthorisationDefaults,
    fields: FEDEX_AUTHORISATION_FIELDS,
    Sheet: FedExAuthorisationSheet,
    side: 16,
    margins: PLAIN_MARGINS,
    letterhead: true,
  },

  ...EXTRA_DOCS,
].map((doc) => ({
  ...doc,

  category:
    doc.category ||
    DOCUMENT_META[doc.id]?.category ||
    'Other documents',

  description:
    doc.description ||
    DOCUMENT_META[doc.id]?.description ||
    'Review and edit this supporting document.',
}));

/* =========================================================
   INITIAL DOCUMENT VALUES
   ========================================================= */

export const getInitialValues = (invoiceData) => {
  const saved = invoiceData.supportingDocuments || {};

  return Object.fromEntries(
    DOCUMENTS.map((doc) => {
      let savedValues;

      if (doc.id === 'cert') {
        savedValues = saved.certificate;
      } else if (doc.id === 'letter') {
        savedValues = saved.authorizationLetter;
      } else {
        savedValues = saved.extraDocuments?.[doc.id];
      }

      return [
        doc.id,
        {
          ...doc.build(invoiceData),
          ...(savedValues || {}),
        },
      ];
    })
  );
};

/* =========================================================
   PDF EXPORT

   Each document begins on a new PDF page.
   Longer documents continue onto additional pages.
   ========================================================= */

/* =========================================================
   EDITABLE FIELD
   ========================================================= */
