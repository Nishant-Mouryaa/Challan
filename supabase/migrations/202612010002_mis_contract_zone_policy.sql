begin;

alter table public.mis_client_rate_cards
  add column zone_policy jsonb not null default '{"version":1}'::jsonb;

alter table public.mis_client_rate_cards
  add constraint mis_rate_cards_zone_policy_check
  check (
    jsonb_typeof(zone_policy) = 'object'
    and zone_policy ? 'version'
    and zone_policy->>'version' in ('1', '2')
  );

comment on column public.mis_client_rate_cards.zone_policy is
  'Version 1 preserves legacy zone classification. Version 2 uses explicit six-zone contract coverage.';

commit;
