import { convertAmountToWords } from '../utils/amountInWords';

/**
 * Defaults for the quotation maker. Every quotation copies these when it is
 * created, so editing one quotation never changes another, and old quotations
 * keep the exact wording they were sent with.
 *
 * Wording may contain {placeholders}; they are filled from `params`
 * (see renderTemplate) so prices and percentages are typed once.
 */

export const QUOTATION_LOGO = '/quotation/dtdc-logo.jpg';

export const DEFAULT_PARAMS = {
  fuel: '40',
  gst: '18',
  insurance: '2',
  insuredHigh: '0.2',
  airDiv: '5000',
  surfaceDiv: '3725',
  startDays: '14',
  minBusiness: '10000',
  stationMin: '50000',
  creditDays: '15',
  interest: '24',
  noticeDays: '30',
  payee: 'ARYAN EXPRESS SERVICES',
  payableAt: 'Mumbai',
};

/** Labels for the "Charges and conditions" form. [key, label, hint] */
export const PARAM_FIELDS = [
  ['fuel', 'Fuel surcharge (%)'],
  ['gst', 'GST (%)'],
  ['insurance', 'Insurance if not insured (%)'],
  ['insuredHigh', 'Insurance if insured by consignor (%)'],
  ['airDiv', 'Air volumetric divisor'],
  ['surfaceDiv', 'Surface volumetric divisor'],
  ['startDays', 'Service starts within (days)'],
  ['minBusiness', 'Minimum monthly business (₹)'],
  ['stationMin', 'Minimum billing per station (₹)'],
  ['creditDays', 'Credit period (days)'],
  ['interest', 'Late payment interest (% p.a.)'],
  ['noticeDays', 'Termination notice (days)'],
  ['payee', 'Cheque / DD in favour of'],
  ['payableAt', 'Payable at'],
];

export const DEFAULT_INTRO =
  'Further to our discussions, for your kind perusal we take this opportunity to provide you an update on DTDC.';

export const DEFAULT_CLOSING =
  'Please find overleaf our special offer for your requirement – from the date of your confirmation of our enclosed offer, we will commence service within {startDays} days.';

export const DEFAULT_PROFILE_BLOCKS = [
  {
    title: 'Pioneer of franchisee system',
    text:
      'DTDC Courier & Cargo Ltd. (DTDC) was incorporated in 1990. Within a span of 18 years, through its business associates DTDC expanded its delivery network across the length & breadth of the country, thereby creating the nation’s Largest Domestic Delivery Network. Today DTDC is the second largest Indian company in the Express industry, with a turnover of Rs.180 Crores in 2007-08, the company enjoys a market share of nearly Rs 300 crores. DTDC is also credited with pioneering the franchisee concept for the courier industry in India, and today has the largest franchisee network.',
  },
  {
    title: 'Nation’s Largest Domestic Network',
    text:
      'Headquartered at Bangalore, with 4 of its Zonal Offices at Delhi, Kolkata, Chennai & Mumbai, DTDC currently serves around 10,000 pin code areas and has over 4,400 franchised outlets supported by more than 200 offices which includes its Regional Offices, Area Offices, Branch Offices, Operational Hubs and Sub-Branches. DTDC has proved itself to be the Nation’s Largest Domestic Network. Being the pioneer of franchisee system in the courier industry DTDC has given entrepreneurial opportunities to over 4,000 Franchisees.',
  },
  {
    title: 'DTDC Overseas',
    text:
      'DTDC has extended its service network to the overseas market and provides services to worldwide destinations using its own branches and international associates at prime gateways like USA, UK, Singapore, UAE, Nepal, Bhutan, Bangladesh, Sri Lanka & Hong Kong. Thanks to its strong IT infrastructure, the company is able to deliver over 11 million consignments a month to customers across the world.',
  },
  {
    title: 'Hybrid Services of Courier & Cargo',
    text:
      'With its operational expertise, coupled with technological excellence, DTDC has consolidated its position in the cargo space, by offering custom-made solutions, thereby partnering with large organizations from manufacturing, technology, banking and healthcare segments, to name a few. Custom-made solutions include forward & reverse movements of replacement / defective spares besides transportation & delivery of finished goods, using its robust & dynamic multi-modal network. DTDC’s gamut of cargo services, apart from point-to-point delivery to warehouses, also includes door-delivery to end-customer, thus extending to the customer, the advantage of hybrid services of both courier & cargo.',
  },
  {
    title: 'Tech Edge',
    text:
      'With its vision of becoming the “most admired and successful express distribution company in India” DTDC constantly endeavours to meet & exceed customers’ expectations of service levels. The system employs cutting edge technology and in-house developed software, aimed at achieving greater Customer Delight. The Company has an in-house-designed Nation-wide Tracking System, with a messaging system & e-mail interface connecting the Company’s Regional Offices and major branches. Today, it has all its terminals across the country connected to a Wide Area Network of numerous Servers, processing data & exchanging information round the clock. Consistently keeping abreast of technology, DTDC utilizes Info-Tech as its virtual vehicle to capture data & provide timely and accurate information on the movement & delivery status of consignments, which is accessible through various digital modes of DTDC Website: www.dtdc.com, Mobile Telephony (SMS +919845324040) & DTDC’s in-house-developed Track & Trace Facility (CTBS & ITBS).',
  },
  {
    title: 'Association with DPD Group and ARAMEX',
    text:
      'To support its ambitious growth plans both in organic and inorganic in the Express and Cargo segment, DTDC has entered into an association with DPD Group and ARAMEX.',
  },
];

let idCounter = 0;
export const uid = () => `q${Date.now().toString(36)}${(idCounter++).toString(36)}`;

export const newRateTable = () => ({
  id: uid(),
  type: 'table',
  columns: ['Weight', 'Local', 'Within Zone', 'Metro', 'Rest of India'],
  rows: [
    ['0 – 500 Gms', '', '', '', ''],
    ['Addl 500 Gms', '', '', '', ''],
  ],
});

export const newRateList = () => ({
  id: uid(),
  type: 'rates',
  heading: 'SURFACE',
  note: 'Minimum Chargeable Wt 10 Kg',
  rows: [
    { label: 'Within City', value: '' },
    { label: 'Within Zone', value: '' },
    { label: 'Metros', value: '' },
    { label: 'Rest of India', value: '' },
    { label: 'North East/ J&K', value: '' },
  ],
});

export const newBanner = () => ({ id: uid(), type: 'banner', text: 'REVERSE PICK UP' });

export const defaultRateSections = () => [
  {
    id: uid(),
    type: 'table',
    columns: ['Weight', 'Local', 'Within Zone', 'Metro', 'Rest of India'],
    rows: [
      ['0 – 500 Gms', '110', '190', '220', '250'],
      ['Addl 500 Gms', '50', '150', '170', '190'],
    ],
  },
  {
    id: uid(),
    type: 'rates',
    heading: 'AIR CARGO',
    note: 'Minimum Chargeable Wt 5 Kg',
    rows: [
      { label: 'Within Zone', value: '220' },
      { label: 'Metros', value: '250' },
      { label: 'Rest of India', value: '280' },
      { label: 'North East/JK', value: '300' },
    ],
  },
  {
    id: uid(),
    type: 'rates',
    heading: 'SURFACE',
    note: 'Minimum Chargeable Wt 10 Kg',
    rows: [
      { label: 'Within City', value: '50' },
      { label: 'Within Zone', value: '70' },
      { label: 'Metros', value: '90' },
      { label: 'Rest of India', value: '100' },
      { label: 'North East/ J&K', value: '110' },
    ],
  },
  { id: uid(), type: 'banner', text: 'REVERSE PICK UP' },
  {
    id: uid(),
    type: 'rates',
    heading: 'SURFACE',
    note: 'Minimum Chargeable Wt 10 Kg',
    rows: [
      { label: 'Within City', value: '80' },
      { label: 'Within Zone', value: '120' },
      { label: 'Metros', value: '140' },
      { label: 'Rest of India', value: '180' },
      { label: 'North East/ J&K', value: 'N/A' },
    ],
  },
  {
    id: uid(),
    type: 'rates',
    heading: 'AIR CARGO',
    note: 'Minimum Chargeable Wt 5 Kg',
    rows: [
      { label: 'Within Zone', value: '220' },
      { label: 'Metros', value: '250' },
      { label: 'Rest of India', value: '280' },
      { label: 'North East/JK', value: '300' },
    ],
  },
];

export const DEFAULT_NOTES = [
  'Fuel surcharge @ {fuel}% would be charged extra.',
  'GST would be charged as per Government norms, which is currently {gst}%.',
  'EDL (External Delivery Location) would be charged extra as per weight and kilometre.',
  'Insurance @ {insurance}% would be charged on the invoice value if shipments are not insured by the consignor.',
  'If the consignor has insured a high-value shipment, it would be charged @ {insuredHigh}% on the invoice value.',
  'Volumetric or dimensional weight will be charged as below.\nAir = Length x Breadth x Height / {airDiv}\nSurface = Length x Breadth x Height / {surfaceDiv}',
];

export const DEFAULT_TERMS = [
  'The Company will book all the consignments of the Customer on credit for the purpose of couriering in good faith in respect of contents thereof. The consignments should not contain any such items or material which are prohibited or contraband by the law of the land. In the event of any consignment containing any of the aforesaid items or material, the Customer agrees and undertakes to indemnify the Company in respect of all claims and losses that occur in respect of such consignments. Further the Customer will be solely responsible for any cost and consequences for booking and couriering such item or material through the Company.',
  'The Company reserves the right to refuse booking of any consignment without assigning any reason whatsoever. Further the Company reserves the right to check any consignment booked by the Customer.',
  'The Customer agrees not to book any of the following items through the Company: a) Currency, b) Gold, c) Drugs, d) Explosive, e) Hazardous Chemicals, f) Bearer Bank DDs or Cheques, g) Liquids, h) Radioactive material, i) Tender documents, j) Share Certificates or any article so banned under the Indian Post Office Act, 1898.',
  'The Company reserves its right to withhold delivery of any consignment booked by the Customer / Consignor if proper acknowledgement, viz. Signature, Company Seal, Date and Time of Delivery is refused by the concerned Consignee and the Company will not be responsible for any consequence or loss due to such non-delivery. Unless otherwise specified all deliveries will be made only at the address mentioned on the consignment / consignment note.',
  'The Customer will provide full address with Pin-Code No. and Telephone No. for all consignments booked for easy identification and prompt delivery. The Company will not deliver any consignment with post-box address only. Further the Company will not provide any proof of delivery in respect of consignment to be delivered to Govt. / Semi Govt. offices.',
  'The Customer agrees to submit a written declaration, stating the value and details of any non-document consignment booked. The Customer also agrees to pack the consignments in such manner so that it is not damaged during transportation.',
  'The Customer agrees to reimburse the Company on demand, any payment incurred by the Company towards Octroi Charges, Sales Tax or any other Government Levies for consignments booked by the Customer.',
  'The Company will do its best to deliver the consignments within the specified time limit; however the Company is not responsible for any loss incurred due to delay in delivery for any reason whatsoever.',
  'The Company will not be responsible for any loss or damage of the consignment caused due to any act of God, such as accidents, any natural calamity, riot, common strike or any other cause whatsoever beyond the control of the Company. The Company in such events will entertain no claim for loss or/and damage.',
  'The Company reserves the right to use any mode of transportation, viz. air, railway, surface or a combination of any or all the modes for couriering the consignments.',
  'Automatic Risk Coverage for Domestic and International Services will be as specified in this contract form. For contracted clients, the same risk surcharge shall prevail and should be settled at the time of bill settlement. Claims, if any, shall be settled within 60 days from the date of receipt of evidence of expenditure and other paperwork to include a) a Letter of Claim b) Consignor Copy c) Declaration / Invoice Copy d) an Undertaking from the Customer that they have no Marine Policy.',
  'The Company will compensate the Customer to the extent of such amount as decided and made good by the insurance company for loss of consignment, if additional payment for special insurance risk coverage is made by the Customer at the time of booking. Claims will be settled at the earliest provided all supporting documents required by the insurance company are furnished by the Customer within the stipulated time.',
  'The Company will accept no claim for loss after 90 days from the date of booking of the concerned consignment, nor will the Company beyond the above period entertain any communication.',
  'The Company holds the right to destroy all records of delivery and other connected documents after 90 days of booking.',
  'The Company agrees to provide proof of deliveries to the Customer against the consignments booked and delivered; however not providing of such proof will not be a pre-condition for holding the payment to the Company by the Customer.',
  'The Customer agrees to make payment to the Company for the charges of couriering of its consignments as per the rates agreed upon and detailed so in the contract, specifying various slab of weights, destinations, time of pick up, point of pick up, contact person etc. within {creditDays} days from the date of bill being submitted to the customer. The Customer also agrees to pay the GST & statutory levies, if any, prevailing at the time of booking. Payments to the Company by the Customer are to be made vide account payee cheque or DD in favour of ‘{payee}’, payable at {payableAt}. The Company holds the right to levy interest @ {interest}% p.a. from the customer for any payments made after the {creditDays}-day credit period. It is advised by the Company that payments should not be made in cash.',
  'It is agreed that the rates quoted by the Company in the contract for customers is subject to a minimum average business of Rs. {minBusinessFmt}/- ({minBusinessWords}) per month. In case the average business per month comes below the above figure, the Company reserves the right to charge the Customer at a higher rate subject to a maximum of its prevailing tariff.',
  'In case the Customer asks the Company to pick up and book consignment from various stations simultaneously, the minimum billing amount per station should be Rs. {stationMinFmt}/- per month.',
  'The arrangement will continue till either party terminates it by giving notice in writing to the other (notice period of {noticeDays} days).',
  'The conditions of carriage printed overleaf on our consignment note / airwaybill are also binding on the Customer.',
];

export const DEFAULT_FOOTER =
  'DTDC Courier & Cargo Ltd, Corporate Office, ‘DTDC House’ No. 3, Victoria Road, Bangalore 560 047\nTel: +91-80-25365032 / 25365039 ~ Fax: +91-80-25514461\nwww.dtdc.com';

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

export const todayIso = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export const formatQuotationDate = (iso) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso || '';
};

export const generateQuotationNo = () => {
  const date = todayIso().replace(/-/g, '');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `QT-${date}-${suffix}`;
};

const inr = (value) => {
  const number = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(number) ? number.toLocaleString('en-IN') : String(value || '');
};

const wordsOf = (value) => {
  const number = Math.round(Number(String(value).replace(/,/g, '')));
  if (!Number.isFinite(number) || number <= 0) return '';
  return convertAmountToWords(number, 'Rupees');
};

/** Replace {placeholders} with the quotation's charge values. Unknown ones stay as typed. */
export const renderTemplate = (text, params = {}) => {
  const values = {
    ...DEFAULT_PARAMS,
    ...params,
    minBusinessFmt: inr(params.minBusiness ?? DEFAULT_PARAMS.minBusiness),
    minBusinessWords: wordsOf(params.minBusiness ?? DEFAULT_PARAMS.minBusiness),
    stationMinFmt: inr(params.stationMin ?? DEFAULT_PARAMS.stationMin),
  };
  return String(text || '').replace(/\{(\w+)\}/g, (match, key) =>
    values[key] === undefined || values[key] === '' ? match : values[key]
  );
};

/** Plain numbers print as 110/-, anything else (N/A, 12% etc.) prints as typed. */
export const formatRate = (value) => {
  const text = String(value ?? '').trim();
  return /^\d+(\.\d+)?$/.test(text) ? `${text}/-` : text;
};

export const buildNewQuotation = () => ({
  quotationNo: generateQuotationNo(),
  date: todayIso(),
  toName: '',
  toCompany: '',
  toAddress: '',
  introText: DEFAULT_INTRO,
  includeProfile: true,
  profileBlocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block })),
  closingText: DEFAULT_CLOSING,
  firmName: 'ARYAN EXPRESS SERVICE',
  signatoryName: 'Satish Vichare',
  signatoryMobile: '9702044398',
  rateSections: defaultRateSections(),
  includeNotes: true,
  params: { ...DEFAULT_PARAMS },
  notes: [...DEFAULT_NOTES],
  includeTerms: true,
  terms: [...DEFAULT_TERMS],
  footerText: DEFAULT_FOOTER,
});

/** Fill anything missing in an older / partial saved quotation. */
export const normalizeQuotation = (saved) => {
  const base = buildNewQuotation();
  const merged = { ...base, ...saved, params: { ...base.params, ...(saved?.params || {}) } };
  merged.rateSections = (merged.rateSections || []).map((section) => ({
    ...section,
    id: section.id || uid(),
  }));
  return merged;
};
