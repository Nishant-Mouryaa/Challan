begin;

-- Client code appears in the legacy tax-invoice bill-to header.
alter table public.mis_client_rate_cards
  add column if not exists client_code text not null default '';

commit;
