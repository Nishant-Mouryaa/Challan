create table if not exists public.cash_booking_rate_cards (
  workspace_id uuid primary key
    references public.workspaces(id) on delete cascade,
  card jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cash_booking_rate_cards enable row level security;

revoke all on public.cash_booking_rate_cards from anon, authenticated;

create index if not exists cash_booking_rate_cards_updated_at_idx
  on public.cash_booking_rate_cards(updated_at desc);
