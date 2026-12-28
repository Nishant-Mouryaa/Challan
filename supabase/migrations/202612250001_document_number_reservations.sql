begin;

-- Keep writes out while existing numbers are registered.
lock table public.documents in share row exclusive mode;

create table if not exists public.document_number_reservations (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('challan', 'international_invoice')),
  number_key text not null,
  primary key (workspace_id, kind, number_key)
);
alter table public.document_number_reservations enable row level security;
revoke all on public.document_number_reservations from public, anon, authenticated;
grant select on public.document_number_reservations to service_role;

-- Historical duplicates are preserved and their numbers are reserved once.
insert into public.document_number_reservations (workspace_id, kind, number_key)
select distinct workspace_id, kind, lower(btrim(document_number))
from public.documents
where kind in ('challan', 'international_invoice') and btrim(document_number) <> ''
on conflict do nothing;

create sequence if not exists public.challan_number_sequence as bigint;
-- Start after the largest legacy suffix. The sequence never moves backwards.
select setval('public.challan_number_sequence',
  greatest(
    (select last_value from public.challan_number_sequence),
    coalesce((select max(substring(document_number from '([0-9]+)$')::bigint)
      from public.documents where kind = 'challan'
      and document_number ~ '^DC-[0-9]{8}-[0-9]{1,12}$'), 1)
  ), true);

create or replace function public.reserve_document_number()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  candidate text;
  serial_value bigint;
  reserved boolean;
begin
  if tg_op = 'UPDATE' and (new.kind <> old.kind or new.workspace_id <> old.workspace_id) then
    raise exception 'Document kind and workspace cannot be changed';
  end if;
  if new.kind not in ('challan', 'international_invoice') then return new; end if;

  if new.kind = 'challan' then
    if tg_op = 'UPDATE' then
      new.document_number := old.document_number;
    else
      loop
        serial_value := nextval('public.challan_number_sequence');
        candidate := 'DC-' || to_char(clock_timestamp() at time zone 'Asia/Kolkata', 'YYYYMMDD')
          || '-' || lpad(serial_value::text, greatest(4, length(serial_value::text)), '0');
        insert into public.document_number_reservations(workspace_id, kind, number_key)
        values (new.workspace_id, new.kind, lower(candidate))
        on conflict do nothing;
        exit when found;
      end loop;
      new.document_number := candidate;
    end if;
    new.payload := jsonb_set(new.payload, '{challanNo}', to_jsonb(new.document_number), true);
    return new;
  end if;

  candidate := lower(btrim(new.document_number));
  if candidate = '' then raise exception 'Invoice number is required'; end if;
  if tg_op = 'UPDATE' then
    if new.workspace_id = old.workspace_id and candidate = lower(btrim(old.document_number)) then
      return new;
    end if;
  end if;
  insert into public.document_number_reservations(workspace_id, kind, number_key)
  values (new.workspace_id, new.kind, candidate)
  on conflict do nothing;
  if not found then
    raise exception using errcode = '23505', message = 'DOCUMENT_NUMBER_RESERVED',
      constraint = 'document_number_reservation';
  end if;
  return new;
end;
$$;

revoke all on function public.reserve_document_number() from public, anon, authenticated;
drop trigger if exists reserve_document_number on public.documents;
create trigger reserve_document_number before insert or update of document_number, payload, workspace_id, kind
on public.documents for each row execute function public.reserve_document_number();

commit;
