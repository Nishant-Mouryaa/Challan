import { parsePostNumber } from './indiaPost.mjs';

const STATES = ['ANDHRA PRADESH', 'ARUNACHAL PRADESH', 'ASSAM', 'BIHAR', 'CHHATTISGARH', 'GOA', 'GUJARAT', 'HARYANA',
  'HIMACHAL PRADESH', 'JHARKHAND', 'KARNATAKA', 'KERALA', 'MADHYA PRADESH', 'MAHARASHTRA', 'MANIPUR', 'MEGHALAYA',
  'MIZORAM', 'NAGALAND', 'ODISHA', 'PUNJAB', 'RAJASTHAN', 'SIKKIM', 'TAMIL NADU', 'TELANGANA', 'TRIPURA',
  'UTTAR PRADESH', 'UTTARAKHAND', 'WEST BENGAL', 'WEST BENEGAL', 'DELHI', 'JAMMU AND KASHMIR', 'JAMMU & KASHMIR',
  'LADAKH', 'PUDUCHERRY', 'CHANDIGARH'];

// Reads the text of India Post booking PDFs (several receipts per page).
export function parsePostPdf(text) {
  const heads = [...text.matchAll(/([A-Z]{2}\d{9}IN)\s*-\s*INLAND/g)];
  return heads.map((head, i) => {
    const block = text.slice(head.index, heads[i + 1]?.index);
    const get = (re) => re.exec(block)?.[1]?.trim() || '';
    const to = /RECEIVER:([\s\S]*?)INDIA\s*-\s*(\d{6})/.exec(block);
    const [name = '', ...rest] = (to?.[1] || '').split('\n').map((l) => l.trim()).filter(Boolean);
    let address = rest.join(' ').replace(/\s+/g, ' ');
    const state = STATES.find((s) => address.endsWith(s)) || '';
    address = address.slice(0, address.length - state.length).trim();
    const date = /(\d{2})-(\d{2})-(20\d{2})/.exec(block);
    const sender = get(/SENDER:([^\n]*)/);
    return {
      number: parsePostNumber(head[1]),
      recipientName: name,
      address,
      // The PDF has no separate city field: take the last word before the state.
      city: address.split(' ').pop() || '',
      state: state === 'WEST BENEGAL' ? 'WEST BENGAL' : state,
      pincode: to?.[2] || '',
      bookingDate: date ? `${date[3]}-${date[2]}-${date[1]}` : '',
      weightG: get(/ChargedWeight\(gms\):\s*(\d+)/),
      tariff: get(/AmountPaid:\s*([\d.]+)/),
      senderName: sender,
      senderCompany: get(/SENDER:[^\n]*\n\s*([^\n]*)/),
    };
  });
}
