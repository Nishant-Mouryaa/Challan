-- Accounting core tests. Run AFTER the migration, as the postgres/owner role
-- (psql or Supabase SQL editor). Uses an existing workspace and a client from it,
-- and ROLLS BACK everything at the end.
--
--   psql "$DATABASE_URL" -f supabase/tests/accounting_core_test.sql
--
-- Requires at least one row in public.workspaces. Client-dimension checks are
-- skipped if that workspace has no mis_clients row.

begin;

create function pg_temp.try_post(p_ws uuid, p_key text, p_lines jsonb, p_src uuid default null, p_date date default '2026-12-01')
returns text language plpgsql as $$
begin
  perform public.accounting_post_journal(p_ws, gen_random_uuid(), p_date, 'test_doc', p_src, p_key, 'test', p_lines);
  return null;
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  ws uuid; actor uuid := gen_random_uuid(); other_ws uuid := gen_random_uuid();
  cash uuid; income uuid; client uuid;
  good jsonb; r1 jsonb; r2 jsonb; rev jsonb; src uuid := gen_random_uuid();
  err text; n integer;
begin
  select id into ws from public.workspaces limit 1;
  assert ws is not null, 'Need at least one workspace to run tests';

  perform public.accounting_seed_default_accounts(ws, actor);
  assert public.accounting_seed_default_accounts(ws, actor) = 0, 'Seeding must be idempotent';

  select id into cash   from public.accounting_accounts where workspace_id = ws and code = '1000';
  select id into income from public.accounting_accounts where workspace_id = ws and code = '4000';
  select id into client from public.mis_clients where workspace_id = ws limit 1;

  good := jsonb_build_array(
    jsonb_build_object('accountId', cash,   'debit', '118.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00',   'credit', '118.00'));

  -- Post + idempotent replay
  r1 := public.accounting_post_journal(ws, actor, '2026-12-01', 'test_doc', src, 'key-0001-abcd', 'invoice', good);
  assert (r1->>'replayed')::boolean = false;
  assert r1->>'voucherNo' like 'JV/2026-27/%';
  assert r1->>'totalAmount' = '118.00';

  r2 := public.accounting_post_journal(ws, actor, '2026-12-01', 'test_doc', src, 'key-0001-abcd', 'invoice', good);
  assert (r2->>'replayed')::boolean = true and r2->>'journalId' = r1->>'journalId', 'Replay must return same journal';

  -- Same key, different payload
  assert pg_temp.try_post(ws, 'key-0001-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash,   'debit', '119.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00',   'credit', '119.00'))) is not null,
    'Key reuse with different payload must fail';

  -- Same source, new key
  assert pg_temp.try_post(ws, 'key-0002-abcd', good, src) is not null, 'Second posting of same source must fail';

  -- Invalid inputs
  assert pg_temp.try_post(ws, 'key-0003-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'debit', '118.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '117.99'))) is not null, 'One-paise imbalance';
  assert pg_temp.try_post(ws, 'key-0004-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'debit', 118, 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '118.00'))) is not null, 'JSON numbers rejected';
  assert pg_temp.try_post(ws, 'key-0005-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'debit', '1.001', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '1.001'))) is not null, 'Three decimals rejected';
  assert pg_temp.try_post(ws, 'key-0006-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'debit', '5.00', 'credit', '5.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '0.00'))) is not null, 'Both sides / zero line';
  assert pg_temp.try_post(ws, 'key-0007-abcd', jsonb_build_array(
    jsonb_build_object('accountId', gen_random_uuid(), 'debit', '5.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '5.00'))) is not null, 'Unknown account';
  assert pg_temp.try_post(ws, 'key-0008-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'workspaceId', other_ws, 'debit', '5.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '5.00'))) is not null, 'Cross-workspace line';
  assert pg_temp.try_post(ws, 'key-0009-abcd', jsonb_build_array(
    jsonb_build_object('accountId', cash, 'vendorId', gen_random_uuid(), 'debit', '5.00', 'credit', '0.00'),
    jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '5.00'))) is not null, 'Vendor dimension not yet available / unknown';
  assert pg_temp.try_post(ws, 'key-0010-abcd', jsonb_build_array(good->0)) is not null, 'Single line';

  if client is not null then
    assert pg_temp.try_post(ws, 'key-0011-abcd', jsonb_build_array(
      jsonb_build_object('accountId', cash, 'clientId', client, 'debit', '5.00', 'credit', '0.00'),
      jsonb_build_object('accountId', income, 'debit', '0.00', 'credit', '5.00')), gen_random_uuid()) is null,
      'Valid client dimension must post';
  end if;

  -- Period lock
  insert into public.accounting_settings (workspace_id, locked_through) values (ws, '2026-11-30')
    on conflict (workspace_id) do update set locked_through = excluded.locked_through;
  assert pg_temp.try_post(ws, 'key-0012-abcd', good, null, '2026-11-30') is not null, 'Locked period must reject';
  assert pg_temp.try_post(ws, 'key-0013-abcd', good, null, '2026-12-02') is null, 'Open period must accept';

  -- Immutability
  begin update public.accounting_journal_lines set debit = 1 where journal_id = (r1->>'journalId')::uuid;
        assert false, 'line update should fail';
  exception when sqlstate '55000' then null; end;
  begin delete from public.accounting_journal_lines where journal_id = (r1->>'journalId')::uuid;
        assert false, 'line delete should fail';
  exception when sqlstate '55000' then null; end;
  begin update public.accounting_journals set narration = 'edited' where id = (r1->>'journalId')::uuid;
        assert false, 'journal edit should fail';
  exception when sqlstate '55000' then null; end;
  begin delete from public.accounting_journals where id = (r1->>'journalId')::uuid;
        assert false, 'journal delete should fail';
  exception when sqlstate '55000' then null; end;

  -- Raw inserts bypassing the function are still caught by the balance trigger at commit time
  begin
    insert into public.accounting_journals (workspace_id, voucher_no, entry_date, source_type, idempotency_key,
                                             request_hash, total_amount, posted_by)
      values (ws, 'RAW/1', '2026-12-05', 'raw_test', 'raw-key-0001', 'x', 10, actor);
    insert into public.accounting_journal_lines (workspace_id, journal_id, line_no, account_id, debit)
      select ws, id, 1, cash, 10 from public.accounting_journals where voucher_no = 'RAW/1' and workspace_id = ws;
    set constraints all immediate;
    assert false, 'unbalanced raw journal should fail';
  exception when sqlstate '23514' then null; end;
  set constraints all deferred;

  -- Reversal
  rev := public.accounting_reverse_journal(ws, actor, (r1->>'journalId')::uuid, 'Invoice cancelled', '2026-12-03', 'rev-key-0001');
  assert (rev->>'replayed')::boolean = false;
  assert (select status from public.accounting_journals where id = (r1->>'journalId')::uuid) = 'reversed';
  assert (select reversed_by_journal_id from public.accounting_journals where id = (r1->>'journalId')::uuid) = (rev->>'journalId')::uuid;

  select count(*) into n from public.accounting_journal_lines l
    where l.journal_id = (rev->>'journalId')::uuid and l.account_id = cash and l.credit = 118.00 and l.debit = 0;
  assert n = 1, 'Reversal must swap sides';

  assert (public.accounting_reverse_journal(ws, actor, (r1->>'journalId')::uuid, 'Invoice cancelled', '2026-12-03', 'rev-key-0001')->>'replayed')::boolean,
    'Reversal retry must be idempotent';

  begin perform public.accounting_reverse_journal(ws, actor, (r1->>'journalId')::uuid, 'Again please', '2026-12-04', 'rev-key-0002');
        assert false, 'second reversal should fail';
  exception when sqlstate '55000' then null; end;
  begin perform public.accounting_reverse_journal(ws, actor, (rev->>'journalId')::uuid, 'Reverse the reversal', '2026-12-04', 'rev-key-0003');
        assert false, 'reversing a reversal should fail';
  exception when sqlstate '55000' then null; end;
  begin perform public.accounting_reverse_journal(ws, actor, (r1->>'journalId')::uuid, 'ab', '2026-12-04', 'rev-key-0004');
        assert false, 'short reason should fail';
  exception when sqlstate '22023' then null; end;

  -- Net effect of original + reversal on cash is zero for this journal pair
  assert (select coalesce(sum(debit) - sum(credit), 0) from public.accounting_journal_lines
          where account_id = cash and journal_id in ((r1->>'journalId')::uuid, (rev->>'journalId')::uuid)) = 0;

  -- Trial balance always balances
  assert (select coalesce(sum(debit),0) = coalesce(sum(credit),0)
          from public.accounting_trial_balance(ws, '2026-12-31')), 'Trial balance must balance';

  raise notice 'Accounting core tests passed.';
end $$;

rollback;
