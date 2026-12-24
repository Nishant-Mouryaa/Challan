begin;

alter table public.mis_shipments
  drop constraint if exists mis_shipments_carrier_check;

alter table public.mis_shipments
  add constraint mis_shipments_carrier_check
  check (carrier in ('DTDC', 'INDIA_POST'));

commit;
