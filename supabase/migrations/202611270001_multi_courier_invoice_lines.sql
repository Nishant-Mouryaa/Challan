begin;

-- External consignments do not have a row in mis_shipments.
alter table public.mis_invoice_lines
  alter column shipment_id drop not null;

alter table public.mis_invoice_lines
  add column if not exists courier_provider text not null default 'DTDC',
  add column if not exists source_type text not null default 'dtdc',
  add column if not exists oda_amount numeric(14,2) not null default 0,
  add column if not exists risk_surcharge numeric(14,2) not null default 0,
  add column if not exists misc_amount numeric(14,2) not null default 0,
  add column if not exists reference_number text not null default '',
  add column if not exists fuel_applicable boolean not null default false,
  add column if not exists fuel_pct numeric(6,2) not null default 30,
  add column if not exists fuel_amount numeric(14,2) not null default 0,
  add column if not exists original_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists edited_snapshot jsonb not null default '{}'::jsonb;

alter table public.mis_invoice_lines
  add constraint mis_invoice_lines_source_type_check
    check (source_type in ('dtdc', 'external')),
  add constraint mis_invoice_lines_fuel_pct_check
    check (fuel_pct >= 0 and fuel_pct <= 100),
  add constraint mis_invoice_lines_nonnegative_charges_check
    check (freight >= 0 and oda_amount >= 0 and risk_surcharge >= 0 and misc_amount >= 0 and fuel_amount >= 0);

alter table public.mis_invoices
  add column if not exists other_charges_total numeric(14,2) not null default 0;

create unique index if not exists mis_invoice_lines_one_active_external_awb
  on public.mis_invoice_lines (workspace_id, courier_provider, consignment_no)
  where active and shipment_id is null;

-- Replace the atomic creation function to save both imported and manual lines.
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
as $$
declare
  v_fy text;
  v_seq integer;
  v_no text;
  v_id uuid;
  v_start integer;
  v_count integer;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;

  v_count := jsonb_array_length(p_lines);
  if v_count > 2000 then raise exception 'TOO_MANY_LINES'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mis-invoice:' || p_workspace_id::text, 0));

  v_start := case when extract(month from p_invoice_date) >= 4
    then extract(year from p_invoice_date)::integer
    else extract(year from p_invoice_date)::integer - 1 end;
  v_fy := v_start::text || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  insert into public.mis_invoice_counters as c (workspace_id, financial_year, last_seq)
  values (p_workspace_id, v_fy, 1)
  on conflict (workspace_id, financial_year)
  do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;

  v_no := p_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0');

  insert into public.mis_invoices (
    workspace_id, client_id, invoice_no, financial_year, seq,
    invoice_date, period_from, period_to, seller, bill_to, terms, supply_type,
    consignment_count, freight_total, other_charges_total,
    fuel_surcharge_pct, fuel_surcharge, taxable_value, gst_rate,
    cgst, sgst, igst, round_off, total
  ) values (
    p_workspace_id, p_client_id, v_no, v_fy, v_seq,
    p_invoice_date, p_period_from, p_period_to,
    coalesce(p_header->'seller', '{}'::jsonb),
    coalesce(p_header->'billTo', '{}'::jsonb),
    coalesce(p_header->'terms', '{}'::jsonb),
    p_header->>'supplyType', v_count,
    (p_header->>'freightTotal')::numeric,
    coalesce((p_header->>'otherChargesTotal')::numeric, 0),
    coalesce((p_header->>'fuelSurchargePct')::numeric, 30),
    (p_header->>'fuelSurcharge')::numeric,
    (p_header->>'taxableValue')::numeric,
    (p_header->>'gstRate')::numeric,
    (p_header->>'cgst')::numeric,
    (p_header->>'sgst')::numeric,
    (p_header->>'igst')::numeric,
    (p_header->>'roundOff')::numeric,
    (p_header->>'total')::numeric
  ) returning id into v_id;

  insert into public.mis_invoice_lines (
    workspace_id, invoice_id, shipment_id, line_no,
    consignment_no, booking_date, recipient_name,
    destination_city, destination_state, destination_pincode,
    weight_kg, zone, freight, courier_provider, source_type,
    oda_amount, risk_surcharge, misc_amount, reference_number,
    fuel_applicable, fuel_pct, fuel_amount,
    original_snapshot, edited_snapshot
  )
  select
    p_workspace_id, v_id,
    nullif(l->>'shipmentId', '')::uuid,
    (l->>'lineNo')::integer,
    l->>'consignmentNo', nullif(l->>'bookingDate', '')::date,
    l->>'recipientName', l->>'destinationCity',
    l->>'destinationState', l->>'destinationPincode',
    (l->>'weightKg')::numeric, l->>'zone', (l->>'freight')::numeric,
    coalesce(l->>'courierProvider', 'DTDC'),
    coalesce(l->>'sourceType', 'dtdc'),
    coalesce((l->>'oda')::numeric, 0),
    coalesce((l->>'riskSurcharge')::numeric, 0),
    coalesce((l->>'misc')::numeric, 0),
    coalesce(l->>'referenceNo', ''),
    coalesce((l->>'fuelApplicable')::boolean, false),
    coalesce((l->>'fuelPct')::numeric, 30),
    coalesce((l->>'fuelAmount')::numeric, 0),
    coalesce(l->'originalSnapshot', '{}'::jsonb),
    coalesce(l->'editedSnapshot', '{}'::jsonb)
  from jsonb_array_elements(p_lines) as l;

  return jsonb_build_object('id', v_id, 'invoiceNo', v_no);
end;
$$;

revoke all on function public.create_mis_invoice(uuid, uuid, date, date, date, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_mis_invoice(uuid, uuid, date, date, date, text, jsonb, jsonb)
  to service_role;

commit;
