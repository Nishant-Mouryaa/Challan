create table if not exists public.international_exporter_profiles (
  workspace_id uuid not null
    references public.workspaces(id) on delete cascade,
  sender_id text not null check (char_length(sender_id) between 1 and 100),
  profile jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, sender_id)
);

alter table public.international_exporter_profiles enable row level security;

revoke all on public.international_exporter_profiles from anon, authenticated;
