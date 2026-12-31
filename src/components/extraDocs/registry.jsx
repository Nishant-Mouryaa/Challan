import { buildPackingListDefaults, buildSliDefaults, buildAnnexureDefaults, buildNonScometDefaults } from "../../utils/exportDocuments";
import { MODE_DOCS, overlayCommercial } from "../extraDocsModes";
import { getCarrier } from "../../data/carriers";
import { PackingListSheet, SliSheet, AnnexureSheet, NonScometSheet, SelfDeclarationSheet, IndemnitySheet, NonHazardousSheet, ExportAuthoritySheet, KycAuthorizationSheet } from "./sheets";
import { packingFields, sliFields, annexureFields, scometFields, selfDeclFields, indemnityFields, nonHazardousFields, exportAuthorityFields, buildNonHazardousDefaults, buildExportAuthorityDefaults, kycAuthorizationFields, buildKycAuthorizationDefaults } from "./fields";

export const EXTRA_DOCS = [
  { id: 'packing', label: 'Packing List', file: 'Packing-List', build: (data) => overlayCommercial('packing', buildPackingListDefaults(data), data),
    fields: packingFields, Sheet: PackingListSheet, side: 12, margins: { top: 12, bottom: 10 }, letterhead: true },
  { id: 'sli', label: 'SLI', file: 'SLI', build: (data) => {
    const carrier = getCarrier(data);
    const carrierName = carrier.id === 'other'
      ? carrier.displayName || carrier.label
      : carrier.label;
    return overlayCommercial('sli', {
      ...buildSliDefaults(data),
      carrierName,
      carrierShort: carrier.short,
      carrierLegalName: carrier.legalName,
    }, data);
  },
    fields: sliFields, Sheet: SliSheet, side: 6, margins: { top: 8, bottom: 8 }, letterhead: false },
  { id: 'annexure', label: 'Annexure-A', file: 'Annexure-A', build: (data) => overlayCommercial('annexure', buildAnnexureDefaults(data), data),
    fields: annexureFields, Sheet: AnnexureSheet, side: 20, margins: { top: 20, bottom: 15 }, letterhead: true },
  { id: 'scomet', label: 'Non-SCOMET Declaration', file: 'Non-SCOMET-Declaration', build: buildNonScometDefaults,
    fields: scometFields, Sheet: NonScometSheet, side: 25, margins: { top: 20, bottom: 15 }, letterhead: true },
    
  // --- NEW DOCUMENTS ---
  { id: 'self_decl', label: 'Shipper Self Declaration', file: 'Shipper-Self-Declaration', 
    build: (data) => {
      const consignor = data.consignorDetails || {};
      const consignee = data.consigneeDetails || {};
      return {
        date: data.invoiceDate ? new Date(data.invoiceDate).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
        awbNo: data.awbNo || '',
        recipientName: consignee.name || '',
        recipientCountry: consignee.country || '',
        shipperName: consignor.company || '',
        shipperAddress: `${consignor.address || ''} ${consignor.building || ''} ${consignor.area || ''}, ${consignor.city || ''} - ${consignor.pin || ''}`,
        shipperMobile: consignor.phone || '',
        aadharNo: consignor.idType === 'aadhaar' ? consignor.aadhaar : '',
        recipientAddress: consignee.address || '',
        recipientCity: consignee.city || '',
        recipientMobile: consignee.phone || '',
        carrierName: getCarrier(data).legalName,
        carrierShort: getCarrier(data).short,
      };
    },
    fields: selfDeclFields, Sheet: SelfDeclarationSheet, side: 15, margins: { top: 20, bottom: 20 }, letterhead: true },

  { id: 'indemnity', label: 'Indemnity Letter', file: 'Indemnity-Fragile',
    build: (data) => {
      const consignor = data.consignorDetails || {};
      const goods = (data.items || []).map((i, idx) => `${idx + 1}) ${i.description}`).join(' ');
      return {
        date: data.invoiceDate ? new Date(data.invoiceDate).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
        companyName: consignor.company || '',
        awbNo: data.awbNo || '',
        contents: goods || 'FRAGILE GOODS',
        carrierName: getCarrier(data).legalName,
        carrierShort: getCarrier(data).short,
      };
    },
    fields: indemnityFields, Sheet: IndemnitySheet, side: 20, margins: { top: 20, bottom: 20 }, letterhead: true },

      {
    id: 'non_hazardous',
    label: 'Non-Hazardous Cargo Certificate',
    file: 'Non-Hazardous-Cargo-Certificate',
    build: buildNonHazardousDefaults,
    fields: nonHazardousFields,
    Sheet: NonHazardousSheet,
    side: 15,
    margins: { top: 20, bottom: 15 },
    letterhead: true,
  },

  {
    id: 'export_authority',
    label: 'Export Clearance Authority Letter',
    file: 'Export-Clearance-Authority-Letter',
    build: buildExportAuthorityDefaults,
    fields: exportAuthorityFields,
    Sheet: ExportAuthoritySheet,
    side: 20,
    margins: { top: 20, bottom: 20 },
    letterhead: true,
  },


    {
    id: 'kyc_authorization',
    label: 'KYC Authorization Letter',
    file: 'KYC-Authorization-Letter',
    build: buildKycAuthorizationDefaults,
    fields: kycAuthorizationFields,
    Sheet: KycAuthorizationSheet,
    side: 15,
    margins: { top: 15, bottom: 15 },
    letterhead: false,
  },


  // --- MODE DOCUMENTS (medicine, electronics) ---
  ...MODE_DOCS,
];
