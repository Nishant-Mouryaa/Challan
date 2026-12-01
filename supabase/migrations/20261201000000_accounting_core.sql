-- Delivery 4 — Accounting core: chart of accounts, immutable journals,
-- transactional posting and reversal.
--
-- ASSUMPTIONS (adjust before running if your schema differs):
--   * public.workspaces(id uuid)            — tenant table
--   * public.mis_clients(id uuid, workspace_id uuid) — customer master
--   * public.vendors does not exist yet. Vendor dimension is REJECTED
--     until that table exists (then it is validated dynamically).
--
-- Additive only: no existing table, invoice or mis_account_entries row is touched.
-- All writes go through the SECURITY DEFINER functions below, callable only by
-- service_role (server-side API routes after membership/permission checks).

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table public.accounting_accounts (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete restrict,
  code          text not null check (code ~ '^[A-Za-z0-9._-]{1,20}$'),
  name          text not null check (length(btrim(name)) between 1 and 200),
  account_type  text not null
                check (account_type in ('asset','liability','equity','income','expense')),
  parent_id     uuid,
  is_postable   boolean not null default true,
  is_active     boolean not null default true,
  system_key    text check (system_key is null or system_key ~ '^[a-z_]{1,40}$'),
  created_at    timestamptz not null default now(),
  created_by    uuid,
  unique (workspace_id, code),
  unique (id, workspace_id),
  foreign key (parent_id, workspace_id)
    references public.accounting_accounts (id, workspace_id)
);

create unique index accounting_accounts_system_key_uq
  on public.accounting_accounts (workspace_id, system_key)
  where system_key is not null;

create table public.accounting_settings (
  workspace_id   uuid primary key references public.workspaces(id) on delete restrict,
  locked_through date,          -- journals dated on/before this are rejected
  updated_at     timestamptz not null default now(),
  updated_by     uuid
);

create table public.accounting_voucher_counters (
  workspace_id   uuid not null references public.workspaces(id) on delete restrict,
  series         text not null,
  financial_year text not null,
  last_number    bigint not null default 0,
  primary key (workspace_id, series, financial_year)
);

create table public.accounting_journals (
  id                   uuid primary key default gen_random_uuid(),
  workspace_id         uuid not null references public.workspaces(id) on delete restrict,
  voucher_no           text not null,
  entry_date           date not null,
  source_type          text not null check (source_type ~ '^[a-z_]{1,40}$'),
  source_id            uuid,
  idempotency_key      text not null check (length(idempotency_key) between 8 and 200),
  request_hash         text not null,
  narration            text not null default '' check (length(narration) <= 1000),
  status               text not null default 'posted' check (status in ('posted','reversed')),
  total_amount         numeric(18,2) not null check (total_amount > 0),
  reverses_journal_id  uuid,
  reversed_by_journal_id uuid,
  reversal_reason      text check (reversal_reason is null or length(btrim(reversal_reason)) between 3 and 500),
  posted_by            uuid not null,
  posted_at            timestamptz not null default now(),
  unique (workspace_id, voucher_no),
  unique (workspace_id, idempotency_key),
  unique (id, workspace_id),
  foreign key (reverses_journal_id, workspace_id)
    references public.accounting_journals (id, workspace_id),
  foreign key (reversed_by_journal_id, workspace_id)
    references public.accounting_journals (id, workspace_id),
  check ((reverses_journal_id is null) = (reversal_reason is null)),
  check (reverses_journal_id is distinct from id)
);

-- One active posting per source document (retries and double-clicks cannot double post).
create unique index accounting_journals_source_uq
  on public.accounting_journals (workspace_id, source_type, source_id)
  where source_id is not null and reverses_journal_id is null;
-- A journal can be reversed at most once.
create unique index accounting_journals_reverses_uq
  on public.accounting_journals (reverses_journal_id) where reverses_journal_id is not null;
create unique index accounting_journals_reversed_by_uq
  on public.accounting_journals (reversed_by_journal_id) where reversed_by_journal_id is not null;
create index accounting_journals_date_idx
  on public.accounting_journals (workspace_id, entry_date);

create table public.accounting_journal_lines (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null,
  journal_id    uuid not null,
  line_no       integer not null check (line_no between 1 and 2000),
  account_id    uuid not null,
  client_id     uuid,
  vendor_id     uuid,
  debit         numeric(18,2) not null default 0 check (debit >= 0),
  credit        numeric(18,2) not null default 0 check (credit >= 0),
  narration     text not null default '' check (length(narration) <= 1000),
  unique (journal_id, line_no),
  check ((debit > 0) <> (credit > 0)),              -- exactly one positive side
  check (client_id is null or vendor_id is null),   -- one party dimension only
  foreign key (journal_id, workspace_id)
    references public.accounting_journals (id, workspace_id),
  foreign key (account_id, workspace_id)
    references public.accounting_accounts (id, workspace_id)
);

create index accounting_lines_account_idx on public.accounting_journal_lines (workspace_id, account_id);
create index accounting_lines_client_idx  on public.accounting_journal_lines (workspace_id, client_id) where client_id is not null;
create index accounting_lines_vendor_idx  on public.accounting_journal_lines (workspace_id, vendor_id) where vendor_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Immutability and integrity triggers
-- ---------------------------------------------------------------------------

create or replace function public.accounting_block_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Posted accounting records are immutable; post a reversal instead.'
    using errcode = '55000';
end $$;

create trigger accounting_lines_no_update_delete
  before update or delete on public.accounting_journal_lines
  for each row execute function public.accounting_block_mutation();
create trigger accounting_lines_no_truncate
  before truncate on public.accounting_journal_lines
  for each statement execute function public.accounting_block_mutation();
create trigger accounting_journals_no_delete
  before delete on public.accounting_journals
  for each row execute function public.accounting_block_mutation();
create trigger accounting_journals_no_truncate
  before truncate on public.accounting_journals
  for each statement execute function public.accounting_block_mutation();

-- The only permitted journal update: marking the original as reversed (once).
create or replace function public.accounting_journal_update_guard()
returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'status' - 'reversed_by_journal_id')
     is distinct from (to_jsonb(old) - 'status' - 'reversed_by_journal_id') then
    raise exception 'Posted journals are immutable.' using errcode = '55000';
  end if;

  if not (old.status = 'posted' and new.status = 'reversed'
          and old.reversed_by_journal_id is null
          and new.reversed_by_journal_id is not null
          and exists (select 1 from public.accounting_journals r
                      where r.id = new.reversed_by_journal_id
                        and r.workspace_id = old.workspace_id
                        and r.reverses_journal_id = old.id)) then
    raise exception 'Invalid journal status change.' using errcode = '55000';
  end if;
  return new;
end $$;

create trigger accounting_journals_update_guard
  before update on public.accounting_journals
  for each row execute function public.accounting_journal_update_guard();

-- Lines may only be added in the same transaction that created the journal.
create or replace function public.accounting_line_insert_guard()
returns trigger language plpgsql as $$
declare v_posted timestamptz;
begin
  select posted_at into v_posted from public.accounting_journals where id = new.journal_id;
  if v_posted is distinct from transaction_timestamp() then
    raise exception 'Lines cannot be added to an already committed journal.' using errcode = '55000';
  end if;
  return new;
end $$;

create trigger accounting_lines_insert_guard
  before insert on public.accounting_journal_lines
  for each row execute function public.accounting_line_insert_guard();

-- Deferred balance check: at commit every journal must have >= 2 lines and
-- debits = credits = header total. Defence in depth behind the posting function.
create or replace function public.accounting_assert_balanced()
returns trigger language plpgsql as $$
declare
  v_journal uuid;
  v_d numeric; v_c numeric; v_n integer; v_total numeric;
begin
  if tg_table_name = 'accounting_journals' then
    v_journal := new.id;
  else
    v_journal := new.journal_id;
  end if;

  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*)
    into v_d, v_c, v_n
    from public.accounting_journal_lines where journal_id = v_journal;
  select total_amount into v_total from public.accounting_journals where id = v_journal;

  if v_n < 2 or v_d <> v_c or v_d <> v_total then
    raise exception 'Journal % is unbalanced or incomplete.', v_journal using errcode = '23514';
  end if;
  return null;
end $$;

create constraint trigger accounting_lines_balanced
  after insert on public.accounting_journal_lines
  deferrable initially deferred
  for each row execute function public.accounting_assert_balanced();
create constraint trigger accounting_journals_balanced
  after insert on public.accounting_journals
  deferrable initially deferred
  for each row execute function public.accounting_assert_balanced();

-- Accounts: tenant and type are fixed once the account has been used.
create or replace function public.accounting_account_guard()
returns trigger language plpgsql as $$
begin
  if new.workspace_id <> old.workspace_id then
    raise exception 'Account workspace cannot change.' using errcode = '55000';
  end if;
  if new.account_type <> old.account_type
     and exists (select 1 from public.accounting_journal_lines where account_id = old.id) then
    raise exception 'Account type cannot change after postings exist.' using errcode = '55000';
  end if;
  return new;
end $$;

create trigger accounting_accounts_guard
  before update on public.accounting_accounts
  for each row execute function public.accounting_account_guard();

-- ---------------------------------------------------------------------------
-- 3. Helpers (mirror src/lib/accounting/journalValidation.mjs)
-- ---------------------------------------------------------------------------

create or replace function public.accounting_parse_money(p_value jsonb, p_label text)
returns numeric language plpgsql immutable as $$
declare v_text text;
begin
  if p_value is null or jsonb_typeof(p_value) <> 'string' then
    raise exception '% must be a decimal string.', p_label using errcode = '22023';
  end if;
  v_text := btrim(p_value #>> '{}');
  if v_text !~ '^\d{1,16}(\.\d{1,2})?$' then
    raise exception '% must be a non-negative decimal with at most two decimal places.', p_label
      using errcode = '22023';
  end if;
  return v_text::numeric;
end $$;

create or replace function public.accounting_parse_uuid(p_value jsonb, p_label text, p_required boolean)
returns uuid language plpgsql immutable as $$
declare v_text text;
begin
  if p_value is null or p_value = 'null'::jsonb or p_value = '""'::jsonb then
    if p_required then
      raise exception '% must be a valid UUID.', p_label using errcode = '22023';
    end if;
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'string' then
    raise exception '% must be a valid UUID.', p_label using errcode = '22023';
  end if;
  v_text := lower(p_value #>> '{}');
  if v_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception '% must be a valid UUID.', p_label using errcode = '22023';
  end if;
  return v_text::uuid;
end $$;

-- Voucher numbers: JV/<Indian FY>/<6-digit>. Increment shares the posting
-- transaction, so a rolled-back posting leaves no gap.
-- NOTE: numbering policy is an open business decision (spec §27); adjust here.
create or replace function public.accounting_next_voucher_no(
  p_workspace_id uuid, p_series text, p_entry_date date)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_start integer; v_fy text; v_n bigint;
begin
  v_start := extract(year from p_entry_date)::int
             - case when extract(month from p_entry_date) >= 4 then 0 else 1 end;
  v_fy := v_start::text || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  insert into public.accounting_voucher_counters as c (workspace_id, series, financial_year, last_number)
  values (p_workspace_id, p_series, v_fy, 1)
  on conflict (workspace_id, series, financial_year)
  do update set last_number = c.last_number + 1
  returning c.last_number into v_n;

  return p_series || '/' || v_fy || '/' || lpad(v_n::text, 6, '0');
end $$;

-- ---------------------------------------------------------------------------
-- 4. Posting (internal) — validation, idempotency, header + lines in one transaction
-- ---------------------------------------------------------------------------

create or replace function public.accounting_post_journal_internal(
  p_workspace_id    uuid,
  p_actor           uuid,
  p_entry_date      date,
  p_source_type     text,
  p_source_id       uuid,
  p_idempotency_key text,
  p_narration       text,
  p_lines           jsonb,
  p_reverses        uuid,
  p_reason          text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c_max constant numeric := 9999999999999999.99;
  v_rec      record;
  v_line     jsonb;
  v_label    text;
  v_norm     jsonb := '[]'::jsonb;
  v_account  uuid;
  v_client   uuid;
  v_vendor   uuid;
  v_ws       uuid;
  v_debit    numeric(18,2);
  v_credit   numeric(18,2);
  v_sum_d    numeric := 0;
  v_sum_c    numeric := 0;
  v_narr     text;
  v_line_narr text;
  v_hash     text;
  v_existing public.accounting_journals;
  v_id       uuid;
  v_voucher  text;
  v_locked   date;
  v_bad      boolean;
begin
  if p_workspace_id is null or p_actor is null or p_entry_date is null then
    raise exception 'Workspace, actor and entry date are required.' using errcode = '22023';
  end if;
  if p_source_type is null or p_source_type !~ '^[a-z_]{1,40}$' then
    raise exception 'Invalid source type.' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 200 then
    raise exception 'An idempotency key of 8-200 characters is required.' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) not between 2 and 2000 then
    raise exception 'A journal requires between 2 and 2,000 lines.' using errcode = '22023';
  end if;

  v_narr := btrim(normalize(coalesce(p_narration, ''), NFKC));
  if length(v_narr) > 1000 then
    raise exception 'Narration must not exceed 1000 characters.' using errcode = '22023';
  end if;

  -- 4a. Format validation and normalisation (no table reads yet).
  for v_rec in
    select e.value as line, e.ordinality as n
    from jsonb_array_elements(p_lines) with ordinality as e(value, ordinality)
  loop
    v_line  := v_rec.line;
    v_label := 'Journal line ' || v_rec.n;

    if jsonb_typeof(v_line) <> 'object' then
      raise exception '% must be an object.', v_label using errcode = '22023';
    end if;

    if v_line ? 'workspaceId' then
      v_ws := public.accounting_parse_uuid(v_line->'workspaceId', v_label || ' workspace', true);
      if v_ws <> p_workspace_id then
        raise exception '% belongs to another workspace.', v_label using errcode = '42501';
      end if;
    end if;

    v_account := public.accounting_parse_uuid(v_line->'accountId', v_label || ' account', true);
    v_client  := public.accounting_parse_uuid(v_line->'clientId',  v_label || ' customer', false);
    v_vendor  := public.accounting_parse_uuid(v_line->'vendorId',  v_label || ' vendor', false);

    if v_client is not null and v_vendor is not null then
      raise exception '% cannot reference both a customer and a vendor.', v_label using errcode = '22023';
    end if;

    v_debit  := public.accounting_parse_money(v_line->'debit',  v_label || ' debit');
    v_credit := public.accounting_parse_money(v_line->'credit', v_label || ' credit');

    if (v_debit = 0 and v_credit = 0) or (v_debit > 0 and v_credit > 0) then
      raise exception '% must have exactly one positive debit or credit.', v_label using errcode = '22023';
    end if;

    if v_line ? 'narration' and jsonb_typeof(v_line->'narration') not in ('string','null') then
      raise exception '% narration must be text.', v_label using errcode = '22023';
    end if;
    v_line_narr := btrim(normalize(coalesce(v_line->>'narration', ''), NFKC));
    if length(v_line_narr) > 1000 then
      raise exception '% narration must not exceed 1000 characters.', v_label using errcode = '22023';
    end if;

    v_sum_d := v_sum_d + v_debit;
    v_sum_c := v_sum_c + v_credit;

    v_norm := v_norm || jsonb_build_array(jsonb_build_object(
      'lineNo',    v_rec.n,
      'accountId', v_account,
      'clientId',  v_client,
      'vendorId',  v_vendor,
      'debit',     v_debit::text,
      'credit',    v_credit::text,
      'narration', v_line_narr));
  end loop;

  if v_sum_d <> v_sum_c then
    raise exception 'Journal debits and credits do not balance.' using errcode = '23514';
  end if;
  if v_sum_d = 0 or v_sum_d > c_max then
    raise exception 'Journal total is outside the supported range.' using errcode = '22003';
  end if;

  v_hash := md5(concat_ws('|', p_entry_date::text, p_source_type,
                          coalesce(p_source_id::text, ''), coalesce(p_reverses::text, ''),
                          v_narr, v_norm::text));

  -- 4b. Idempotency: same key + same request returns the original result.
  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text || ':' || p_idempotency_key, 0));

  select * into v_existing
    from public.accounting_journals
   where workspace_id = p_workspace_id and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_hash <> v_hash then
      raise exception 'Idempotency key was already used for a different request.' using errcode = '23505';
    end if;
    return jsonb_build_object('journalId', v_existing.id, 'voucherNo', v_existing.voucher_no,
                              'totalAmount', v_existing.total_amount::text, 'replayed', true);
  end if;

  -- 4c. Database-dependent validation.
  select locked_through into v_locked from public.accounting_settings where workspace_id = p_workspace_id;
  if v_locked is not null and p_entry_date <= v_locked then
    raise exception 'Accounting period is locked through %.', v_locked using errcode = '55000';
  end if;

  if exists (
    select 1
    from (select distinct (e->>'accountId')::uuid as id from jsonb_array_elements(v_norm) e) l
    left join public.accounting_accounts a
      on a.id = l.id and a.workspace_id = p_workspace_id
    where a.id is null or not a.is_active or not a.is_postable
  ) then
    raise exception 'Every account must exist in this workspace, be active and be postable.'
      using errcode = '23503';
  end if;

  if exists (select 1 from jsonb_array_elements(v_norm) e where e->>'clientId' is not null) then
    if exists (
      select 1
      from (select distinct (e->>'clientId')::uuid as id from jsonb_array_elements(v_norm) e
            where e->>'clientId' is not null) l
      left join public.mis_clients c on c.id = l.id and c.workspace_id = p_workspace_id
      where c.id is null
    ) then
      raise exception 'Every customer must exist in this workspace.' using errcode = '23503';
    end if;
  end if;

  if exists (select 1 from jsonb_array_elements(v_norm) e where e->>'vendorId' is not null) then
    if to_regclass('public.vendors') is null then
      raise exception 'Vendor dimension is unavailable until the vendors table exists.' using errcode = '0A000';
    end if;
    execute $q$
      select exists (
        select 1
        from (select distinct (e->>'vendorId')::uuid as id from jsonb_array_elements($1) e
              where e->>'vendorId' is not null) l
        left join public.vendors v on v.id = l.id and v.workspace_id = $2
        where v.id is null)
    $q$ into v_bad using v_norm, p_workspace_id;
    if v_bad then
      raise exception 'Every vendor must exist in this workspace.' using errcode = '23503';
    end if;
  end if;

  if p_source_id is not null and p_reverses is null and exists (
    select 1 from public.accounting_journals
     where workspace_id = p_workspace_id and source_type = p_source_type
       and source_id = p_source_id and reverses_journal_id is null) then
    raise exception 'This source document is already posted.' using errcode = '23505';
  end if;

  -- 4d. Write header and lines (single transaction; deferred trigger re-checks balance).
  v_voucher := public.accounting_next_voucher_no(p_workspace_id, 'JV', p_entry_date);

  insert into public.accounting_journals (
    workspace_id, voucher_no, entry_date, source_type, source_id, idempotency_key,
    request_hash, narration, total_amount, reverses_journal_id, reversal_reason, posted_by)
  values (
    p_workspace_id, v_voucher, p_entry_date, p_source_type, p_source_id, p_idempotency_key,
    v_hash, v_narr, v_sum_d, p_reverses, p_reason, p_actor)
  returning id into v_id;

  insert into public.accounting_journal_lines (
    workspace_id, journal_id, line_no, account_id, client_id, vendor_id, debit, credit, narration)
  select p_workspace_id, v_id, (e->>'lineNo')::int, (e->>'accountId')::uuid,
         (e->>'clientId')::uuid, (e->>'vendorId')::uuid,
         (e->>'debit')::numeric, (e->>'credit')::numeric, e->>'narration'
  from jsonb_array_elements(v_norm) e;

  return jsonb_build_object('journalId', v_id, 'voucherNo', v_voucher,
                            'totalAmount', v_sum_d::numeric(18,2)::text, 'replayed', false);
end $$;

-- ---------------------------------------------------------------------------
-- 5. Public posting and reversal functions
-- ---------------------------------------------------------------------------

create or replace function public.accounting_post_journal(
  p_workspace_id    uuid,
  p_actor           uuid,
  p_entry_date      date,
  p_source_type     text,
  p_source_id       uuid,
  p_idempotency_key text,
  p_narration       text,
  p_lines           jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_source_type = 'reversal' then
    raise exception 'Use accounting_reverse_journal for reversals.' using errcode = '22023';
  end if;
  return public.accounting_post_journal_internal(
    p_workspace_id, p_actor, p_entry_date, p_source_type, p_source_id,
    p_idempotency_key, p_narration, p_lines, null, null);
end $$;

create or replace function public.accounting_reverse_journal(
  p_workspace_id    uuid,
  p_actor           uuid,
  p_journal_id      uuid,
  p_reason          text,
  p_entry_date      date,
  p_idempotency_key text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_orig     public.accounting_journals;
  v_existing public.accounting_journals;
  v_lines    jsonb;
  v_result   jsonb;
begin
  if length(v_reason) not between 3 and 500 then
    raise exception 'A reversal reason of 3-500 characters is required.' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 200 then
    raise exception 'An idempotency key of 8-200 characters is required.' using errcode = '22023';
  end if;

  -- Retry of a completed reversal returns the original result.
  select * into v_existing from public.accounting_journals
   where workspace_id = p_workspace_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.reverses_journal_id is distinct from p_journal_id then
      raise exception 'Idempotency key was already used for a different request.' using errcode = '23505';
    end if;
    return jsonb_build_object('journalId', v_existing.id, 'voucherNo', v_existing.voucher_no,
                              'totalAmount', v_existing.total_amount::text, 'replayed', true);
  end if;

  -- Serialise concurrent reversal attempts on the same journal.
  select * into v_orig from public.accounting_journals
   where id = p_journal_id and workspace_id = p_workspace_id
   for update;
  if not found then
    raise exception 'Journal not found in this workspace.' using errcode = '23503';
  end if;
  if v_orig.reverses_journal_id is not null then
    raise exception 'A reversal journal cannot itself be reversed.' using errcode = '55000';
  end if;
  if v_orig.status <> 'posted' then
    raise exception 'Journal % has already been reversed.', v_orig.voucher_no using errcode = '55000';
  end if;
  if p_entry_date is null or p_entry_date < v_orig.entry_date then
    raise exception 'Reversal date cannot be earlier than the original entry date.' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object(
           'accountId', l.account_id,
           'clientId',  l.client_id,
           'vendorId',  l.vendor_id,
           'debit',     l.credit::text,      -- sides swapped
           'credit',    l.debit::text,
           'narration', l.narration) order by l.line_no)
    into v_lines
    from public.accounting_journal_lines l
   where l.journal_id = v_orig.id;

  v_result := public.accounting_post_journal_internal(
    p_workspace_id, p_actor, p_entry_date, 'reversal', v_orig.id, p_idempotency_key,
    'Reversal of ' || v_orig.voucher_no || ': ' || v_reason,
    v_lines, v_orig.id, v_reason);

  update public.accounting_journals
     set status = 'reversed',
         reversed_by_journal_id = (v_result->>'journalId')::uuid
   where id = v_orig.id;

  return v_result;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Default chart of accounts (starter template — accountant must review)
-- ---------------------------------------------------------------------------

create or replace function public.accounting_seed_default_accounts(p_workspace_id uuid, p_actor uuid)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count integer;
begin
  with seed(code, name, account_type, system_key) as (values
    ('1000','Cash in Hand','asset','cash_in_hand'),
    ('1010','Bank Accounts','asset','bank_default'),
    ('1100','Accounts Receivable (Customers)','asset','accounts_receivable'),
    ('1200','GST Input Credit','asset','gst_input'),
    ('1210','TDS Receivable','asset','tds_receivable'),
    ('2000','Accounts Payable (Vendors)','liability','accounts_payable'),
    ('2100','GST Output - CGST','liability','gst_output_cgst'),
    ('2110','GST Output - SGST','liability','gst_output_sgst'),
    ('2120','GST Output - IGST','liability','gst_output_igst'),
    ('2200','Customer Advances / Unapplied Receipts','liability','customer_advances'),
    ('3000','Owner Capital','equity','owner_capital'),
    ('3900','Retained Earnings','equity','retained_earnings'),
    ('4000','Freight Income','income','freight_income'),
    ('4010','Fuel Surcharge Income','income','fuel_income'),
    ('4900','Other Income','income','other_income'),
    ('5000','Carrier Cost (Purchases)','expense','carrier_cost'),
    ('5100','Pickup and Delivery Expense','expense',null),
    ('5110','Salary Expense','expense',null),
    ('5120','Rent Expense','expense',null),
    ('5130','Electricity and Internet','expense',null),
    ('5140','Vehicle Fuel and Maintenance','expense',null),
    ('5150','Packaging and Stationery','expense',null),
    ('5900','Round Off','expense','round_off'),
    ('5990','Miscellaneous Expense','expense',null))
  insert into public.accounting_accounts (workspace_id, code, name, account_type, system_key, created_by)
  select p_workspace_id, code, name, account_type, system_key, p_actor from seed
  on conflict (workspace_id, code) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Trial balance (verification aid; full reports come in a later delivery)
-- ---------------------------------------------------------------------------

create or replace function public.accounting_trial_balance(p_workspace_id uuid, p_as_of date)
returns table (account_id uuid, code text, name text, account_type text, debit numeric, credit numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.id, a.code, a.name, a.account_type,
         greatest(sum(l.debit) - sum(l.credit), 0),
         greatest(sum(l.credit) - sum(l.debit), 0)
  from public.accounting_accounts a
  join public.accounting_journal_lines l on l.account_id = a.id and l.workspace_id = a.workspace_id
  join public.accounting_journals j on j.id = l.journal_id
  where a.workspace_id = p_workspace_id and j.entry_date <= p_as_of
  group by a.id, a.code, a.name, a.account_type
  order by a.code
$$;

-- ---------------------------------------------------------------------------
-- 8. Lock-down: RLS on, no client access; service_role only
-- ---------------------------------------------------------------------------

alter table public.accounting_accounts         enable row level security;
alter table public.accounting_settings         enable row level security;
alter table public.accounting_voucher_counters enable row level security;
alter table public.accounting_journals         enable row level security;
alter table public.accounting_journal_lines    enable row level security;

revoke all on public.accounting_accounts, public.accounting_settings,
              public.accounting_voucher_counters, public.accounting_journals,
              public.accounting_journal_lines from public, anon, authenticated;
grant select, insert, update on public.accounting_accounts to service_role;
grant select, insert, update on public.accounting_settings to service_role;
grant select on public.accounting_voucher_counters, public.accounting_journals,
                public.accounting_journal_lines to service_role;

revoke all on function
  public.accounting_post_journal_internal(uuid,uuid,date,text,uuid,text,text,jsonb,uuid,text),
  public.accounting_next_voucher_no(uuid,text,date),
  public.accounting_post_journal(uuid,uuid,date,text,uuid,text,text,jsonb),
  public.accounting_reverse_journal(uuid,uuid,uuid,text,date,text),
  public.accounting_seed_default_accounts(uuid,uuid),
  public.accounting_trial_balance(uuid,date)
  from public, anon, authenticated;

grant execute on function
  public.accounting_post_journal(uuid,uuid,date,text,uuid,text,text,jsonb),
  public.accounting_reverse_journal(uuid,uuid,uuid,text,date,text),
  public.accounting_seed_default_accounts(uuid,uuid),
  public.accounting_trial_balance(uuid,date)
  to service_role;

commit;
