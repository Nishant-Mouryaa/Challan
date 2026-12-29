begin;
alter table public.mis_account_entries
  drop constraint mis_account_entries_transaction_type_check,
  drop constraint mis_account_entries_type_matches_party;
alter table public.mis_account_entries
  add constraint mis_account_entries_transaction_type_check check (
    transaction_type in ('payment','credit_note','debit_note','vendor_bill','tds','opening_balance')),
  add constraint mis_account_entries_type_matches_party check (
    (account_type = 'customer' and transaction_type in ('payment','credit_note','debit_note','tds','opening_balance'))
    or (account_type = 'vendor' and transaction_type in ('payment','credit_note','debit_note','vendor_bill')));
commit;
