import React from 'react';
import { authenticatedFetch } from "../../lib/supabaseClient";
import { ZONES } from "../../lib/misBilling";
import { DEFAULT_FUEL_SURCHARGE_PCT, EXPLICIT_FUEL_POLICY_VERSION } from "../../lib/misRatePlans";

export async function requestJson(url, options = {}) {
  const response = await authenticatedFetch(url, options);

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('The server returned an unexpected response.');
  }

  if (!response.ok) {
    throw new Error(result.error || 'The request could not be completed.');
  }

  return result;
}

export const sendJson = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const inr = (value) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

export const shortDate = (value) => {
  if (!value) return '';

  const [y, m, d] = String(value).slice(0, 10).split('-');

  return d && m && y ? `${d}/${m}/${y}` : value;
};

export const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );

const zoneLabel = Object.fromEntries(ZONES.map((z) => [z.key, z.label]));

export function previousMonthRange() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);

  const iso = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;

  return { from: iso(first), to: iso(last) };
}

export const EMPTY_PROFILE = {
  businessName: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  gstin: '',
  phone: '',
  email: '',
  originCity: '',
  originState: '',
  originPincode: '',
  metroCities: '',
  invoicePrefix: 'AN',
  sacCode: '996812',
  gstRate: 18,
  bankDetails: '',
  terms: '',
};

export const emptyCard = () => ({
  clientCode: '',
  billingName: '',
  billingAddress: '',
  billingState: '',
  gstin: '',
  fuelSurchargePct: DEFAULT_FUEL_SURCHARGE_PCT,
  fuelPolicyVersion: EXPLICIT_FUEL_POLICY_VERSION,
  minCharge: 0,
  products: {},
  seriesProducts: {},
  zonePolicy: { version: 1 },
});

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export const ICONS = {
  invoices: (
    <svg {...iconProps}><path d="M7 3h8l4 4v14H7z" /><path d="M15 3v4h4" /><path d="M10 12h6M10 16h6" /></svg>
  ),
  new: (
    <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>
  ),
  walkin: (
    <svg {...iconProps}><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>
  ),
  rates: (
    <svg {...iconProps}><path d="M3 12 12 3h8v8l-9 9z" /><circle cx="15.5" cy="8.5" r="1.2" /></svg>
  ),
  profile: (
    <svg {...iconProps}><path d="M4 21V7l8-4 8 4v14" /><path d="M9 21v-6h6v6M9 10h.01M15 10h.01" /></svg>
  ),
};

export const TABS = [
  {
    key: 'invoices',
    label: 'Invoices',
    group: 'Billing',
    title: 'Invoices',
    desc: 'Every bill raised from your MIS consignments, newest first. Open one to print, export or cancel it.',
  },
  {
    key: 'new',
    label: 'New invoice',
    group: 'Billing',
    title: 'New invoice',
    desc: 'Pick a client and a booking period. The bill is built from their consignments using their rate card.',
  },
  {
    key: 'walkin',
    label: 'Quick bills',
    group: 'Billing',
    title: 'Quick bills',
    desc: 'Walk-in and one-off bills without a client rate card.',
  },
  {
    key: 'rates',
    label: 'Rate cards',
    group: 'Setup',
    title: 'Rate cards',
    desc: 'Weight slabs by destination zone, fuel surcharge and GST for each client.',
  },
  {
    key: 'profile',
    label: 'Billing profile',
    group: 'Setup',
    title: 'Billing profile',
    desc: 'The seller details printed at the top of every bill.',
  },
];

/* ---------------------------------------------------------
   Page
   --------------------------------------------------------- */
