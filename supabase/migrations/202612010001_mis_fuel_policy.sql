begin;

-- Version 1: stored zero means the legacy 30% default.
-- Version 2: stored zero means no fuel surcharge.
-- Existing cards stay on version 1; issued invoices are untouched.
alter table public.mis_client_rate_cards
  add column fuel_policy_version smallint not null default 1;

alter table public.mis_client_rate_cards
  add constraint mis_rate_cards_fuel_policy_version_check
  check (fuel_policy_version in (1, 2));

comment on column public.mis_client_rate_cards.fuel_policy_version is
  '1: legacy zero means 30%; 2: explicit zero means no fuel.';

commit;
