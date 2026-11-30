-- Saved Shipment Weight & Dimensions sheets.
--
-- Sheets are stored in public.documents with kind = 'weight_sheet', so they use the same
-- workspace isolation and row-level security as challans and invoices.
--
-- They do NOT count toward the monthly challan/invoice allowance: the usage count skips them
-- and creating one never hits DOCUMENT_LIMIT_REACHED. An active subscription or trial is still
-- required, exactly as for other documents.

-- 1. Allow the new document kind. Drop whichever check constraint currently restricts "kind".
do $$
declare
  existing record;
begin
  for existing in
    select conname
    from pg_constraint
    where conrelid = 'public.documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.documents drop constraint %I', existing.conname);
  end loop;
end
$$;

alter table public.documents
  add constraint documents_kind_check
  check (kind in ('challan', 'international_invoice', 'weight_sheet'));

-- 2. Same function as before, except weight sheets are not counted and not limited.
create or replace function public.create_workspace_document(
  target_workspace_id uuid,
  target_kind text,
  target_document_number text,
  target_document_date text,
  target_party_name text,
  target_payload jsonb
)
returns public.documents
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  subscription public.workspace_subscriptions%rowtype;
  document_limit integer;
  billing_period_start timestamptz;
  documents_used bigint;
  created_document public.documents%rowtype;
begin
  select *
    into subscription
    from public.workspace_subscriptions
    where workspace_id = target_workspace_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SUBSCRIPTION_REQUIRED';
  end if;

  if subscription.status = 'trialing' then
    if now() >= subscription.trial_ends_at then
      raise exception using errcode = 'P0001', message = 'SUBSCRIPTION_REQUIRED';
    end if;
  elsif subscription.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'SUBSCRIPTION_REQUIRED';
  end if;

  if target_kind <> 'weight_sheet' then
    document_limit := case subscription.plan_code
      when 'starter' then 100
      when 'business' then 500
      when 'enterprise' then 0
    end;

    billing_period_start := coalesce(
      subscription.current_period_start,
      subscription.trial_started_at
    );

    select count(*)
      into documents_used
      from public.documents
      where workspace_id = target_workspace_id
        and kind <> 'weight_sheet'
        and created_at >= billing_period_start;

    if document_limit > 0 and documents_used >= document_limit then
      raise exception using errcode = 'P0001', message = 'DOCUMENT_LIMIT_REACHED';
    end if;
  end if;

  insert into public.documents (
    workspace_id,
    kind,
    document_number,
    document_date,
    party_name,
    payload
  )
  values (
    target_workspace_id,
    target_kind,
    target_document_number,
    target_document_date,
    target_party_name,
    target_payload
  )
  returning * into created_document;

  return created_document;
end;
$$;
