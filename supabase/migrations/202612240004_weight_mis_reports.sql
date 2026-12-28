begin;

create table if not exists public.weight_mis_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  sheets jsonb not null check (jsonb_typeof(sheets) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists weight_mis_reports_workspace_updated_idx
  on public.weight_mis_reports(workspace_id, updated_at desc);
alter table public.weight_mis_reports enable row level security;
revoke all on public.weight_mis_reports from anon, authenticated;
grant select, insert, update, delete on public.weight_mis_reports to service_role;

commit;
