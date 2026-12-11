begin;

/* =========================================================
   WALK-IN (QUICK) BILLS

   Counter bills for customers who are not MIS clients: no client,
   no rate card. Two document types, each with its own number series:

     tax_invoice  GST charged (CGST+SGST or IGST)
     cash_memo    no GST charged

   Lines are stored on the bill as JSON; the figures are checked by
   the create function so a bill that does not add up cannot be saved.
   ========================================================= */

create table public.mis_walkin_sequences (
  workspace_id uuid not null,
  doc_type text not null check (doc_type in ('tax_invoice', 'cash_memo')),
  last_seq integer not null default 0 check (last_seq >= 0),
  primary key (workspace_id, doc_type)
);

create table public.mis_walkin_bills (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,

  doc_type text not null check (doc_type in ('tax_invoice', 'cash_memo')),
  bill_no text not null,
  seq integer not null,
  bill_date date not null,

  status text not null default 'issued'
    check (status in ('issued', 'cancelled')),

  -- Snapshots, so an old bill never changes when settings change.
  seller jsonb not null default '{}'::jsonb,
  party jsonb not null default '{}'::jsonb,
  terms jsonb not null default '{}'::jsonb,

  supply_type text not null check (supply_type in ('intra', 'inter')),
  gst_rate numeric(5, 2) not null default 0,

  freight_total numeric(14, 2) not null default 0,
  other_charges_total numeric(14, 2) not null default 0,
  fuel_surcharge numeric(14, 2) not null default 0,
  taxable_value numeric(14, 2) not null default 0,
  cgst numeric(14, 2) not null default 0,
  sgst numeric(14, 2) not null default 0,
  igst numeric(14, 2) not null default 0,
  round_off numeric(8, 2) not null default 0,
  total numeric(14, 2) not null default 0,

  payment_mode text not null default 'cash'
    check (payment_mode in ('cash', 'upi', 'card', 'bank', 'credit')),
  payment_ref text not null default '',
  notes text not null default '',

  lines jsonb not null default '[]'::jsonb,
  consignment_count integer not null default 0,

  created_at timestamptz not null default now(),
  cancelled_at timestamptz,

  constraint mis_walkin_bills_number_unique
    unique (workspace_id, bill_no),

  constraint mis_walkin_bills_lines_array
    check (jsonb_typeof(lines) = 'array'),

  constraint mis_walkin_bills_tax_matches_supply_type
    check (
      (supply_type = 'intra' and igst = 0)
      or (supply_type = 'inter' and cgst = 0 and sgst = 0)
    ),

  -- A cash memo never carries tax.
  constraint mis_walkin_bills_cash_memo_has_no_tax
    check (
      doc_type = 'tax_invoice'
      or (gst_rate = 0 and cgst = 0 and sgst = 0 and igst = 0)
    )
);

create index mis_walkin_bills_workspace_created_idx
  on public.mis_walkin_bills (workspace_id, created_at desc);

create index mis_walkin_bills_workspace_date_idx
  on public.mis_walkin_bills (workspace_id, bill_date desc);

create or replace function public.create_mis_walkin_bill(
  p_workspace_id uuid,
  p_doc_type text,
  p_bill_date date,
  p_prefix text,
  p_header jsonb,
  p_lines jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_seq integer;
  v_no text;
  v_id uuid;
  v_count integer;
  v_supply text;
  v_freight numeric;
  v_other numeric;
  v_fuel numeric;
  v_taxable numeric;
  v_cgst numeric;
  v_sgst numeric;
  v_igst numeric;
  v_round numeric;
  v_total numeric;
begin
  if p_doc_type not in ('tax_invoice', 'cash_memo') then
    raise exception 'INVALID_DOC_TYPE';
  end if;

  if jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;

  v_count := jsonb_array_length(p_lines);
  if v_count > 100 then raise exception 'TOO_MANY_LINES'; end if;

  if p_bill_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'BILL_DATE_IN_FUTURE';
  end if;

  v_supply := p_header->>'supplyType';
  if v_supply is null or v_supply not in ('intra', 'inter') then
    raise exception 'INVALID_SUPPLY_TYPE';
  end if;

  v_freight := (p_header->>'freightTotal')::numeric;
  v_other := coalesce((p_header->>'otherChargesTotal')::numeric, 0);
  v_fuel := coalesce((p_header->>'fuelSurcharge')::numeric, 0);
  v_taxable := (p_header->>'taxableValue')::numeric;
  v_cgst := coalesce((p_header->>'cgst')::numeric, 0);
  v_sgst := coalesce((p_header->>'sgst')::numeric, 0);
  v_igst := coalesce((p_header->>'igst')::numeric, 0);
  v_round := coalesce((p_header->>'roundOff')::numeric, 0);
  v_total := (p_header->>'total')::numeric;

  if abs((v_freight + v_other + v_fuel) - v_taxable) > 0.005
     or abs((v_taxable + v_cgst + v_sgst + v_igst + v_round) - v_total) > 0.005
  then
    raise exception 'TOTAL_MISMATCH';
  end if;

  if (v_supply = 'intra' and v_igst <> 0)
     or (v_supply = 'inter' and (v_cgst <> 0 or v_sgst <> 0)) then
    raise exception 'TAX_DOES_NOT_MATCH_SUPPLY_TYPE';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('mis-walkin:' || p_workspace_id::text, 0)
  );

  insert into public.mis_walkin_sequences as s
    (workspace_id, doc_type, last_seq)
  values (p_workspace_id, p_doc_type, 1)
  on conflict (workspace_id, doc_type)
  do update set last_seq = s.last_seq + 1
  returning last_seq into v_seq;

  v_no := p_prefix || lpad(v_seq::text, 4, '0');

  insert into public.mis_walkin_bills (
    workspace_id, doc_type, bill_no, seq, bill_date,
    seller, party, terms, supply_type, gst_rate,
    freight_total, other_charges_total, fuel_surcharge, taxable_value,
    cgst, sgst, igst, round_off, total,
    payment_mode, payment_ref, notes, lines, consignment_count
  ) values (
    p_workspace_id, p_doc_type, v_no, v_seq, p_bill_date,
    coalesce(p_header->'seller', '{}'::jsonb),
    coalesce(p_header->'party', '{}'::jsonb),
    coalesce(p_header->'terms', '{}'::jsonb),
    v_supply,
    coalesce((p_header->>'gstRate')::numeric, 0),
    v_freight, v_other, v_fuel, v_taxable,
    v_cgst, v_sgst, v_igst, v_round, v_total,
    coalesce(p_header->>'paymentMode', 'cash'),
    coalesce(p_header->>'paymentRef', ''),
    coalesce(p_header->>'notes', ''),
    p_lines,
    v_count
  ) returning id into v_id;

  return jsonb_build_object('id', v_id, 'billNo', v_no);
end;
$$;

alter table public.mis_walkin_sequences enable row level security;
alter table public.mis_walkin_bills enable row level security;

revoke all privileges on table
  public.mis_walkin_sequences,
  public.mis_walkin_bills
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.mis_walkin_sequences,
  public.mis_walkin_bills
to service_role;

revoke all on function public.create_mis_walkin_bill(
  uuid, text, date, text, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.create_mis_walkin_bill(
  uuid, text, date, text, jsonb, jsonb
) to service_role;

commit;
