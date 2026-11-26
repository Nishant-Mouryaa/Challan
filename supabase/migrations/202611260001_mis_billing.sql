begin;

/* =========================================================
   MIS BILLING

   Bills each client's consignments from mis_shipments using
   a per-client rate card (weight slabs by destination zone),
   a fuel surcharge and GST.

   Access only through authenticated Next.js API routes.
   ========================================================= */

/* ---------------------------------------------------------
   BILLING PROFILE (seller details, origin, GST) - one per
   workspace
   --------------------------------------------------------- */

create table public.mis_billing_settings (
  workspace_id uuid primary key,

  business_name text not null default '',
  address text not null default '',
  city text not null default '',
  state text not null default '',
  pincode text not null default '',
  gstin text not null default '',
  phone text not null default '',
  email text not null default '',

  -- Used to classify each destination into a zone.
  origin_city text not null default '',
  origin_state text not null default '',
  origin_pincode text not null default '',
  metro_cities text not null default
    'DELHI,MUMBAI,KOLKATA,CHENNAI,BANGALORE,BENGALURU,HYDERABAD,AHMEDABAD,PUNE',

  invoice_prefix text not null default 'INV',
  sac_code text not null default '996812',
  gst_rate numeric(5, 2) not null default 18,

  bank_details text not null default '',
  terms text not null default '',

  updated_at timestamptz not null default now(),

  constraint mis_billing_gst_rate_range
    check (gst_rate >= 0 and gst_rate <= 40),

  constraint mis_billing_prefix_format
    check (invoice_prefix ~ '^[A-Za-z0-9-]{1,12}$')
);

/* ---------------------------------------------------------
   PER-CLIENT RATE CARD

   rates = {
     "local":  {"first": 30, "extra": 25},
     "state":  {...}, "metro": {...}, "roi": {...}, "special": {...}
   }
   first = price of the first slab, extra = price of each
   additional slab. A slab is slab_kg wide.
   --------------------------------------------------------- */

create table public.mis_client_rate_cards (
  workspace_id uuid not null,
  client_id uuid not null,

  billing_name text not null default '',
  billing_address text not null default '',
  billing_state text not null default '',
  gstin text not null default '',

  fuel_surcharge_pct numeric(6, 2) not null default 0,
  slab_kg numeric(8, 3) not null default 0.5,
  min_charge numeric(12, 2) not null default 0,

  rates jsonb not null default '{}'::jsonb,

  updated_at timestamptz not null default now(),

  primary key (workspace_id, client_id),

  constraint mis_rate_cards_client_same_workspace
    foreign key (workspace_id, client_id)
    references public.mis_clients (workspace_id, id)
    on delete cascade,

  constraint mis_rate_cards_fuel_range
    check (fuel_surcharge_pct >= 0 and fuel_surcharge_pct <= 100),

  constraint mis_rate_cards_slab_positive
    check (slab_kg > 0 and slab_kg <= 100),

  constraint mis_rate_cards_min_charge_nonnegative
    check (min_charge >= 0),

  constraint mis_rate_cards_rates_object
    check (jsonb_typeof(rates) = 'object')
);

/* ---------------------------------------------------------
   INVOICE NUMBER SEQUENCE (per workspace, per financial year)
   --------------------------------------------------------- */

create table public.mis_invoice_counters (
  workspace_id uuid not null,
  financial_year text not null,
  last_seq integer not null default 0,

  primary key (workspace_id, financial_year)
);

/* ---------------------------------------------------------
   INVOICES
   --------------------------------------------------------- */

create table public.mis_invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  client_id uuid not null,

  invoice_no text not null,
  financial_year text not null,
  seq integer not null,
  invoice_date date not null,

  period_from date not null,
  period_to date not null,

  status text not null default 'issued'
    check (status in ('issued', 'cancelled')),

  -- Snapshots so old invoices never change when settings change.
  seller jsonb not null default '{}'::jsonb,
  bill_to jsonb not null default '{}'::jsonb,
  terms jsonb not null default '{}'::jsonb,

  supply_type text not null check (supply_type in ('intra', 'inter')),

  consignment_count integer not null default 0,
  freight_total numeric(14, 2) not null default 0,
  fuel_surcharge_pct numeric(6, 2) not null default 0,
  fuel_surcharge numeric(14, 2) not null default 0,
  taxable_value numeric(14, 2) not null default 0,
  gst_rate numeric(5, 2) not null default 0,
  cgst numeric(14, 2) not null default 0,
  sgst numeric(14, 2) not null default 0,
  igst numeric(14, 2) not null default 0,
  round_off numeric(8, 2) not null default 0,
  total numeric(14, 2) not null default 0,

  created_at timestamptz not null default now(),
  cancelled_at timestamptz,

  constraint mis_invoices_workspace_id_unique
    unique (workspace_id, id),

  constraint mis_invoices_number_unique
    unique (workspace_id, invoice_no),

  constraint mis_invoices_period_order
    check (period_from <= period_to),

  constraint mis_invoices_client_same_workspace
    foreign key (workspace_id, client_id)
    references public.mis_clients (workspace_id, id)
    on delete restrict
);

create index mis_invoices_workspace_created_idx
  on public.mis_invoices (workspace_id, created_at desc);

create index mis_invoices_client_idx
  on public.mis_invoices (workspace_id, client_id, created_at desc);

/* ---------------------------------------------------------
   INVOICE LINES (one per consignment)
   --------------------------------------------------------- */

create table public.mis_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  invoice_id uuid not null,
  shipment_id uuid not null,

  line_no integer not null,

  consignment_no text not null,
  booking_date date,
  recipient_name text,
  destination_city text,
  destination_state text,
  destination_pincode text,

  weight_kg numeric(14, 4) not null,
  zone text not null,
  freight numeric(14, 2) not null,

  -- false once the invoice is cancelled, which frees the
  -- consignment to be billed again.
  active boolean not null default true,

  constraint mis_invoice_lines_invoice_same_workspace
    foreign key (workspace_id, invoice_id)
    references public.mis_invoices (workspace_id, id)
    on delete cascade,

  constraint mis_invoice_lines_shipment_same_workspace
    foreign key (workspace_id, shipment_id)
    references public.mis_shipments (workspace_id, id)
    on delete restrict
);

-- A consignment can be on only one live invoice: no double billing.
create unique index mis_invoice_lines_one_active_per_shipment
  on public.mis_invoice_lines (workspace_id, shipment_id)
  where active;

create index mis_invoice_lines_invoice_idx
  on public.mis_invoice_lines (workspace_id, invoice_id, line_no);

/* ---------------------------------------------------------
   ATOMIC INVOICE CREATION
   Allocates the next number and inserts header + lines in
   one transaction. Totals are computed by the API route.
   --------------------------------------------------------- */

create or replace function public.create_mis_invoice(
  p_workspace_id uuid,
  p_client_id uuid,
  p_invoice_date date,
  p_period_from date,
  p_period_to date,
  p_prefix text,
  p_header jsonb,
  p_lines jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as
$$
declare
  v_fy text;
  v_seq integer;
  v_no text;
  v_id uuid;
  v_start integer;
  v_count integer;
begin
  if jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;

  v_count := jsonb_array_length(p_lines);

  if v_count > 2000 then
    raise exception 'TOO_MANY_LINES';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('mis-invoice:' || p_workspace_id::text, 0)
  );

  -- Indian financial year: April to March, e.g. 2026-27
  v_start := case
    when extract(month from p_invoice_date) >= 4
      then extract(year from p_invoice_date)::integer
    else extract(year from p_invoice_date)::integer - 1
  end;

  v_fy := v_start::text || '-' ||
    lpad(((v_start + 1) % 100)::text, 2, '0');

  insert into public.mis_invoice_counters as c
    (workspace_id, financial_year, last_seq)
  values (p_workspace_id, v_fy, 1)
  on conflict (workspace_id, financial_year)
  do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;

  v_no := p_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0');

  insert into public.mis_invoices (
    workspace_id, client_id, invoice_no, financial_year, seq,
    invoice_date, period_from, period_to,
    seller, bill_to, terms, supply_type,
    consignment_count, freight_total,
    fuel_surcharge_pct, fuel_surcharge, taxable_value,
    gst_rate, cgst, sgst, igst, round_off, total
  )
  values (
    p_workspace_id, p_client_id, v_no, v_fy, v_seq,
    p_invoice_date, p_period_from, p_period_to,
    coalesce(p_header->'seller', '{}'::jsonb),
    coalesce(p_header->'billTo', '{}'::jsonb),
    coalesce(p_header->'terms', '{}'::jsonb),
    p_header->>'supplyType',
    v_count,
    (p_header->>'freightTotal')::numeric,
    (p_header->>'fuelSurchargePct')::numeric,
    (p_header->>'fuelSurcharge')::numeric,
    (p_header->>'taxableValue')::numeric,
    (p_header->>'gstRate')::numeric,
    (p_header->>'cgst')::numeric,
    (p_header->>'sgst')::numeric,
    (p_header->>'igst')::numeric,
    (p_header->>'roundOff')::numeric,
    (p_header->>'total')::numeric
  )
  returning id into v_id;

  insert into public.mis_invoice_lines (
    workspace_id, invoice_id, shipment_id, line_no,
    consignment_no, booking_date, recipient_name,
    destination_city, destination_state, destination_pincode,
    weight_kg, zone, freight
  )
  select
    p_workspace_id,
    v_id,
    (l->>'shipmentId')::uuid,
    (l->>'lineNo')::integer,
    l->>'consignmentNo',
    nullif(l->>'bookingDate', '')::date,
    l->>'recipientName',
    l->>'destinationCity',
    l->>'destinationState',
    l->>'destinationPincode',
    (l->>'weightKg')::numeric,
    l->>'zone',
    (l->>'freight')::numeric
  from jsonb_array_elements(p_lines) as l;

  return jsonb_build_object(
    'id', v_id,
    'invoiceNo', v_no
  );
end;
$$;

/* ---------------------------------------------------------
   CANCEL: keeps the invoice number on record, frees the
   consignments so they can be billed on a new invoice.
   --------------------------------------------------------- */

create or replace function public.cancel_mis_invoice(
  p_workspace_id uuid,
  p_invoice_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as
$$
declare
  v_updated integer;
begin
  update public.mis_invoices
  set status = 'cancelled', cancelled_at = now()
  where workspace_id = p_workspace_id
    and id = p_invoice_id
    and status = 'issued';

  get diagnostics v_updated = row_count;

  if v_updated = 0 then
    return false;
  end if;

  update public.mis_invoice_lines
  set active = false
  where workspace_id = p_workspace_id
    and invoice_id = p_invoice_id;

  return true;
end;
$$;

/* ---------------------------------------------------------
   SECURITY
   --------------------------------------------------------- */

alter table public.mis_billing_settings enable row level security;
alter table public.mis_client_rate_cards enable row level security;
alter table public.mis_invoice_counters enable row level security;
alter table public.mis_invoices enable row level security;
alter table public.mis_invoice_lines enable row level security;

revoke all privileges on table
  public.mis_billing_settings,
  public.mis_client_rate_cards,
  public.mis_invoice_counters,
  public.mis_invoices,
  public.mis_invoice_lines
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.mis_billing_settings,
  public.mis_client_rate_cards,
  public.mis_invoice_counters,
  public.mis_invoices,
  public.mis_invoice_lines
to service_role;

revoke all on function public.create_mis_invoice(
  uuid, uuid, date, date, date, text, jsonb, jsonb
) from public, anon, authenticated;

revoke all on function public.cancel_mis_invoice(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.create_mis_invoice(
  uuid, uuid, date, date, date, text, jsonb, jsonb
) to service_role;

grant execute on function public.cancel_mis_invoice(uuid, uuid)
  to service_role;

commit;
