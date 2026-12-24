begin;

alter table public.mis_shipments
  drop constraint if exists mis_shipments_carrier_check;
alter table public.mis_shipments
  add constraint mis_shipments_carrier_check check (carrier in ('DTDC', 'INDIA_POST', 'BLUE_DART')),
  add column if not exists length_cm numeric(12, 4) check (length_cm > 0),
  add column if not exists width_cm numeric(12, 4) check (width_cm > 0),
  add column if not exists height_cm numeric(12, 4) check (height_cm > 0);

create or replace function public.get_mis_export_rows(
  p_workspace_id uuid,
  p_client_id uuid,
  p_from date,
  p_to date,
  p_search text,
  p_delivery_status text,
  p_content text
)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as
$$
select coalesce(
    jsonb_agg(
      to_jsonb(export_row)
      order by
        export_row.booking_date desc,
        export_row.consignment_no,
        export_row.id
    ),
    '[]'::jsonb
  )
  from (
    select
      s.id,
      s.booking_date,
      s.booking_at,
      s.consignment_no,
      s.carrier,
      s.length_cm,
      s.width_cm,
      s.height_cm,
      s.booking_reference,
      s.sender_name,
      c.name as client_name,
      s.recipient_name,
      s.recipient_address,
      s.content,
      s.destination_city,
      s.destination_state,
      s.destination_pincode,
      s.current_status,
      s.status_code,
      s.status_description,
      s.milestone,
      s.received_by,
      s.delivered_at,
      s.expected_delivery_date,
      s.revised_expected_delivery_date,
      s.failed_reason,
      s.delivery_remarks,
      s.pieces,
      s.shipment_type,
      s.transport_mode,
      s.pudo_service_type,
      s.workspace_service_type,
      s.booking_weight_kg,
      s.tracking_weight_kg,
      s.needs_review,
      s.review_reason
    from public.mis_shipments s
    left join public.mis_clients c
      on c.workspace_id = s.workspace_id
      and c.id = s.client_id
    where s.workspace_id = p_workspace_id
      and (
        p_client_id is null
        or s.client_id = p_client_id
      )
      and s.booking_date >= p_from
      and s.booking_date <= p_to
      and s.parent_consignment_no is null
      and (
        nullif(btrim(p_search), '') is null
        or position(
          lower(btrim(p_search)) in lower(s.consignment_no)
        ) > 0
      )
      and (
        p_delivery_status = 'all'
        or (
          p_delivery_status = 'delivered'
          and s.current_status = 'Delivered'
        )
        or (
          p_delivery_status = 'not-delivered'
          and coalesce(s.current_status, '') <> 'Delivered'
        )
      )
      and (
        nullif(btrim(p_content), '') is null
        or position(
          lower(btrim(p_content)) in lower(coalesce(s.content, ''))
        ) > 0
      )
    order by
      s.booking_date desc,
      s.consignment_no,
      s.id
    limit 10001
  ) export_row;
$$;

revoke all on function public.get_mis_export_rows(
  uuid, uuid, date, date, text, text, text
) from public, anon, authenticated;

grant execute on function public.get_mis_export_rows(
  uuid, uuid, date, date, text, text, text
) to service_role;

commit;
