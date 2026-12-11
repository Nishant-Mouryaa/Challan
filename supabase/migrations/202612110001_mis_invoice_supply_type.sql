begin;

/* =========================================================
   MIS INVOICE CORRECTNESS

   1. Store the real supply type and IGST. The previous version of
      create_mis_invoice always wrote 'intra' and igst = 0.
   2. Let the caller choose the invoice date, with database-level
      guards (not in the future, not before the period ends).
   3. Refuse to save an invoice whose figures do not add up.

   Invoice numbering is unchanged: one running series that does
   not reset each financial year.
   ========================================================= */

-- Invoices saved before this migration that were marked 'inter' had
-- their IGST displayed as an even CGST/SGST split. Flag them so they
-- keep displaying the same way; nothing stored is rewritten.
alter table public.mis_invoices
  add column if not exists legacy_gst_display boolean not null default false;

update public.mis_invoices
set legacy_gst_display = true
where supply_type = 'inter'
  and legacy_gst_display = false;

-- New rows must be internally consistent. NOT VALID skips existing rows.
alter table public.mis_invoices
  add constraint mis_invoices_tax_matches_supply_type
  check (
    (supply_type = 'intra' and igst = 0)
    or (supply_type = 'inter' and cgst = 0 and sgst = 0)
  ) not valid;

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
  if jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;

  v_count := jsonb_array_length(p_lines);
  if v_count > 2000 then raise exception 'TOO_MANY_LINES'; end if;

  if p_invoice_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'INVOICE_DATE_IN_FUTURE';
  end if;

  if p_invoice_date < p_period_to then
    raise exception 'INVOICE_DATE_BEFORE_PERIOD_END';
  end if;

  v_supply := p_header->>'supplyType';
  if v_supply is null or v_supply not in ('intra', 'inter') then
    raise exception 'INVALID_SUPPLY_TYPE';
  end if;

  v_freight := (p_header->>'freightTotal')::numeric;
  v_other := coalesce((p_header->>'otherChargesTotal')::numeric, 0);
  v_fuel := (p_header->>'fuelSurcharge')::numeric;
  v_taxable := (p_header->>'taxableValue')::numeric;
  v_cgst := (p_header->>'cgst')::numeric;
  v_sgst := (p_header->>'sgst')::numeric;
  v_igst := coalesce((p_header->>'igst')::numeric, 0);
  v_round := (p_header->>'roundOff')::numeric;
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
    hashtextextended('mis-invoice:' || p_workspace_id::text, 0)
  );

  v_start := case when extract(month from p_invoice_date) >= 4
    then extract(year from p_invoice_date)::integer
    else extract(year from p_invoice_date)::integer - 1 end;
  v_fy := v_start::text || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  -- One running series, never reset (same as the previous version).
  insert into public.mis_invoice_sequences as s (workspace_id, last_seq)
  values (p_workspace_id, 1)
  on conflict (workspace_id)
  do update set last_seq = s.last_seq + 1
  returning last_seq into v_seq;

  v_no := p_prefix || lpad(v_seq::text, 4, '0');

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
    v_supply,
    v_count,
    v_freight,
    v_other,
    coalesce((p_header->>'fuelSurchargePct')::numeric, 30),
    v_fuel,
    v_taxable,
    (p_header->>'gstRate')::numeric,
    v_cgst, v_sgst, v_igst,
    v_round,
    v_total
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

revoke all on function public.create_mis_invoice(
  uuid, uuid, date, date, date, text, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.create_mis_invoice(
  uuid, uuid, date, date, date, text, jsonb, jsonb
) to service_role;

commit;
