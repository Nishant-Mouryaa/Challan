create table public.mis_shipment_reassignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  shipment_id uuid not null,
  consignment_no text not null,
  previous_client_id uuid,
  new_client_id uuid not null,
  source_customer_name text,
  reason text not null,
  performed_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),

  constraint mis_shipment_reassignments_reason_not_empty
    check (length(btrim(reason)) between 3 and 500),

  constraint mis_shipment_reassignments_previous_client_same_workspace
    foreign key (workspace_id, previous_client_id)
    references public.mis_clients(workspace_id, id)
    on delete restrict,

  constraint mis_shipment_reassignments_new_client_same_workspace
    foreign key (workspace_id, new_client_id)
    references public.mis_clients(workspace_id, id)
    on delete restrict,

  constraint mis_shipment_reassignments_shipment_same_workspace
    foreign key (workspace_id, shipment_id)
    references public.mis_shipments(workspace_id, id)
    on delete restrict
);

create index mis_shipment_reassignments_workspace_created_idx
  on public.mis_shipment_reassignments(workspace_id, created_at desc);

alter table public.mis_shipment_reassignments enable row level security;

create or replace function public.reassign_mis_shipments(
  p_workspace_id uuid,
  p_shipment_ids uuid[],
  p_client_id uuid,
  p_reason text,
  p_performed_by uuid,
  p_update_alias boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_shipment public.mis_shipments%rowtype;
  v_shipment_id uuid;
  v_reassigned integer := 0;
  v_source_name text;
  v_normalized_name text;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if p_workspace_id is null then
    raise exception 'Workspace is required';
  end if;

  if p_shipment_ids is null
    or coalesce(array_length(p_shipment_ids, 1), 0) < 1
    or coalesce(array_length(p_shipment_ids, 1), 0) > 200
  then
    raise exception 'Choose between 1 and 200 consignments';
  end if;

  if p_client_id is null then
    raise exception 'Choose a destination client';
  end if;

  if length(v_reason) < 3 or length(v_reason) > 500 then
    raise exception 'A correction reason must contain 3 to 500 characters';
  end if;

  if not exists (
    select 1
    from public.mis_clients
    where workspace_id = p_workspace_id
      and id = p_client_id
  ) then
    raise exception 'Destination client was not found';
  end if;

  foreach v_shipment_id in array p_shipment_ids
  loop
    select *
    into v_shipment
    from public.mis_shipments
    where workspace_id = p_workspace_id
      and id = v_shipment_id
    for update;

    if not found then
      raise exception 'Consignment % was not found', v_shipment_id;
    end if;

    if exists (
      select 1
      from public.mis_invoice_lines line
      join public.mis_invoices invoice
        on invoice.workspace_id = line.workspace_id
       and invoice.id = line.invoice_id
      where line.workspace_id = p_workspace_id
        and line.shipment_id = v_shipment.id
        and line.active = true
        and invoice.status = 'issued'
    ) then
      raise exception 'Consignment % is already included in an issued invoice', v_shipment.consignment_no;
    end if;

    if v_shipment.client_id is distinct from p_client_id then
      insert into public.mis_shipment_reassignments (
        workspace_id,
        shipment_id,
        consignment_no,
        previous_client_id,
        new_client_id,
        source_customer_name,
        reason,
        performed_by
      )
      values (
        p_workspace_id,
        v_shipment.id,
        v_shipment.consignment_no,
        v_shipment.client_id,
        p_client_id,
        v_shipment.source_customer_name,
        v_reason,
        p_performed_by
      );

      update public.mis_shipments
      set
        client_id = p_client_id,
        needs_review = false,
        review_reason = null,
        version = version + 1,
        updated_at = now()
      where workspace_id = p_workspace_id
        and id = v_shipment.id;

      v_reassigned := v_reassigned + 1;
    end if;

    v_source_name := nullif(btrim(coalesce(v_shipment.source_customer_name, '')), '');
    v_normalized_name := v_shipment.normalized_customer_name;

    if coalesce(p_update_alias, true)
      and v_source_name is not null
      and v_normalized_name is not null
    then
      insert into public.mis_client_aliases (
        workspace_id,
        client_id,
        source_name,
        normalized_source_name
      )
      values (
        p_workspace_id,
        p_client_id,
        v_source_name,
        v_normalized_name
      )
      on conflict (workspace_id, normalized_source_name)
      do update set
        client_id = excluded.client_id,
        source_name = excluded.source_name;
    end if;
  end loop;

  return jsonb_build_object(
    'reassigned', v_reassigned,
    'requested', coalesce(array_length(p_shipment_ids, 1), 0)
  );
end;
$$;

revoke all on function public.reassign_mis_shipments(uuid, uuid[], uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.reassign_mis_shipments(uuid, uuid[], uuid, text, uuid, boolean) to service_role;
