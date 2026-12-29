begin;
alter table public.mis_account_entries
  add column invoice_id uuid,
  add column taxable numeric(14,2),
  add column cgst numeric(14,2),
  add column sgst numeric(14,2),
  add column igst numeric(14,2),
  add constraint mis_account_entries_invoice_same_workspace
    foreign key (workspace_id, invoice_id) references public.mis_invoices (workspace_id, id);

-- CN/26-27/0001, consecutive per workspace and financial year.
create function public.number_gst_note() returns trigger language plpgsql as $$
declare fy int; prefix text; n int;
begin
  if new.invoice_id is null then return new; end if;
  fy := extract(year from new.entry_date - interval '3 months');
  prefix := case new.transaction_type when 'credit_note' then 'CN/' else 'DN/' end
            || lpad((fy % 100)::text, 2, '0') || '-' || lpad(((fy + 1) % 100)::text, 2, '0') || '/';
  perform pg_advisory_xact_lock(hashtext(new.workspace_id::text || prefix));
  select coalesce(max(split_part(document_no, '/', 3)::int), 0) + 1 into n
    from public.mis_account_entries
    where workspace_id = new.workspace_id and invoice_id is not null and document_no like prefix || '%';
  new.document_no := prefix || lpad(n::text, 4, '0');
  return new;
end $$;
create trigger mis_account_entries_number_note before insert on public.mis_account_entries
  for each row execute function public.number_gst_note();
commit;
