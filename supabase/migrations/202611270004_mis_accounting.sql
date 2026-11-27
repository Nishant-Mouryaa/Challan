begin;

create table public.mis_account_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  account_type text not null check (account_type in ('customer', 'vendor')),
  client_id uuid,
  account_name text not null check (length(btrim(account_name)) between 1 and 160),
  transaction_type text not null check (
    transaction_type in ('payment', 'credit_note', 'debit_note', 'vendor_bill')
  ),
  entry_date date not null,
  document_no text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  payment_method text not null default '',
  reference text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),

  constraint mis_account_entries_client_same_workspace
    foreign key (workspace_id, client_id)
    references public.mis_clients (workspace_id, id)
    on delete restrict,
  constraint mis_account_entries_party_matches_type
    check (
      (account_type = 'customer' and client_id is not null)
      or (account_type = 'vendor' and client_id is null)
    ),
  constraint mis_account_entries_type_matches_party
    check (
      (account_type = 'customer' and transaction_type in ('payment', 'credit_note', 'debit_note'))
      or (account_type = 'vendor' and transaction_type in ('payment', 'credit_note', 'debit_note', 'vendor_bill'))
    )
);

create index mis_account_entries_workspace_date_idx
  on public.mis_account_entries (workspace_id, entry_date desc, created_at desc);

create index mis_account_entries_customer_idx
  on public.mis_account_entries (workspace_id, client_id, entry_date);

create index mis_account_entries_vendor_idx
  on public.mis_account_entries (workspace_id, account_name, entry_date)
  where account_type = 'vendor';

alter table public.mis_account_entries enable row level security;

revoke all privileges on table public.mis_account_entries
  from public, anon, authenticated;
grant select, insert, update, delete on table public.mis_account_entries
  to service_role;

commit;
